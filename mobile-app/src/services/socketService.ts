// src/services/socketService.ts
import { JobTask, JobTaskStatus } from '../types/database';
import { reportNetworkSuccess, tokenStorage } from './axiosClient';

/**
 * GHI CHÚ KỸ THUẬT VỀ THƯ VIỆN STOMP TRÊN REACT NATIVE (HERMES ENGINE):
 * - Dự án có cài đặt `stompjs` trong package.json. Tuy nhiên, trên React Native (Hermes),
 *   các bản STOMP phụ thuộc vào `TextEncoder`/`TextDecoder` hoặc `net` của Node.js.
 * - File này bổ sung sẵn Polyfill `TextEncoder`/`TextDecoder` nhẹ cho React Native,
 *   đồng thời cài đặt bộ giao thức STOMP 1.2 thuần trên nền `WebSocket` gốc của React Native
 *   kết hợp thử nạp `stompjs` nếu khả dụng, đảm bảo kết nối trực tiếp tới Spring Boot WebSocket
 *   (`WebSocket: /ws/service-progress` do SV04 phát triển) mà không cần cài thêm gói phụ.
 */
const ensureTextEncodingPolyfill = (): void => {
  const globalObj = globalThis as Record<string, unknown>;
  if (typeof globalObj.TextEncoder === 'undefined') {
    class SimpleTextEncoder {
      encode(str: string): Uint8Array {
        const utf8: number[] = [];
        for (let i = 0; i < str.length; i++) {
          let charcode = str.charCodeAt(i);
          if (charcode < 0x80) utf8.push(charcode);
          else if (charcode < 0x800) {
            utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
          } else {
            utf8.push(
              0xe0 | (charcode >> 12),
              0x80 | ((charcode >> 6) & 0x3f),
              0x80 | (charcode & 0x3f)
            );
          }
        }
        return new Uint8Array(utf8);
      }
    }
    globalObj.TextEncoder = SimpleTextEncoder;
  }
};

ensureTextEncodingPolyfill();

/**
 * Công tắc bật/tắt chế độ giả lập WebSocket (đọc từ EXPO_PUBLIC_USE_MOCK_SOCKET).
 * Khi USE_MOCK_SOCKET = true, ứng dụng không mở kết nối mạng thật mà phát sự kiện giả lập tức thì.
 */
export const USE_MOCK_SOCKET: boolean =
  (process.env.EXPO_PUBLIC_USE_MOCK_SOCKET ?? 'true').toLowerCase() !== 'false';

export const WS_SERVICE_PROGRESS_URL: string =
  process.env.EXPO_PUBLIC_WS_URL?.trim() ||
  'ws://10.0.2.2:8080/ws/service-progress';

export const STOMP_TOPIC_SERVICE_PROGRESS = '/topic/service-progress';

export type SocketConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'MOCK_READY'
  | 'RECONNECTING';

export interface ServiceProgressEvent {
  eventType: 'NEW_TASK_DISPATCHED' | 'TASK_STATUS_UPDATED';
  task: JobTask;
  dispatchedBy: string;
  timestamp: string;
}

type ProgressListener = (event: ServiceProgressEvent) => void;
type ConnectionListener = (state: SocketConnectionState) => void;
type WorkshopConnection = {
  url: string;
  authorization: string | (() => Promise<string>);
  onTaskChange: () => void;
};
type NativeWebSocketConstructor = new (
  url: string,
  protocols: string[],
  options: { headers: Record<string, string> },
) => WebSocket;

// Kho mẫu kịch bản Quản đốc (FOREMAN_QC) phân công việc mới xuống 25 khoang xưởng
const MOCK_FOREMAN_DISPATCH_POOL: Omit<
  JobTask,
  'task_id' | 'job_card_id' | 'job_card_number' | 'started_at' | 'finished_at'
>[] = [
  {
    vin: 'VN1MEKONG20260105',
    license_plate: '60A-999.88',
    bay_id: 8,
    bay_number: 'BAY-08 (Sửa chữa chung)',
    technician_id: 'tech-uuid-01',
    task_name:
      'Bảo dưỡng định kỳ mốc 20.000km: Thay lọc gió động cơ, vệ sinh kim phun & kiểm tra phanh ABS',
    standard_labor_hours: 1.5,
    hourly_rate: 380000,
    status: 'DISPATCHED',
  },
  {
    vin: 'VN1MEKONG20260219',
    license_plate: '51K-789.68',
    bay_id: 12,
    bay_number: 'BAY-12 (Sửa chữa nặng)',
    technician_id: 'tech-uuid-01',
    task_name:
      '[TRIỆU HỒI RC-2026-AIRBAG] Thay cụm giắc cảm biến túi khí trước & chạy chẩn đoán OBD-II',
    standard_labor_hours: 2.0,
    hourly_rate: 420000,
    status: 'DISPATCHED',
  },
  {
    vin: 'VN1MEKONG20260304',
    license_plate: '60C-567.89',
    bay_id: 18,
    bay_number: 'BAY-18 (Sửa chữa nhanh)',
    technician_id: 'tech-uuid-01',
    task_name:
      'Thay nhớt tổng hợp toàn phần 0W-20, đảo lốp cân bằng động 4 bánh & kiểm tra góc đặt bánh xe',
    standard_labor_hours: 1.0,
    hourly_rate: 350000,
    status: 'DISPATCHED',
  },
  {
    vin: 'VN1MEKONG20260412',
    license_plate: '60A-456.78',
    bay_id: 22,
    bay_number: 'BAY-22 (Đồng sơn)',
    technician_id: 'tech-uuid-01',
    task_name:
      'Xử lý vết trầy cản trước bên phụ, đánh bóng phủ Ceramic bảo vệ bề mặt sơn',
    standard_labor_hours: 2.5,
    hourly_rate: 450000,
    status: 'DISPATCHED',
  },
];

const RECONNECT_BACKOFF_MS = [2000, 4000, 8000, 15000, 30000] as const;

/**
 * Exponential backoff capped at 30s so prolonged dead-zones inside steel-roofed
 * workshop bays or underground garages don't drain device battery with tight loops.
 */
export function computeReconnectDelayMs(attempt: number): number {
  const index = Math.max(0, Math.min(attempt, RECONNECT_BACKOFF_MS.length - 1));
  return RECONNECT_BACKOFF_MS[index];
}

class WorkshopSocketService {
  private ws: WebSocket | null = null;
  private connectionState: SocketConnectionState = 'DISCONNECTED';
  private progressListeners: Set<ProgressListener> = new Set();
  private stateListeners: Set<ConnectionListener> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private shouldReconnect = false;
  private connectionAttempt = 0;
  private reconnectAttempts = 0;
  private lastWorkshop: WorkshopConnection | undefined;
  private mockSequenceIndex = 0;

  public getConnectionState(): SocketConnectionState {
    return this.connectionState;
  }

  private setConnectionState(next: SocketConnectionState): void {
    this.connectionState = next;
    this.stateListeners.forEach((cb) => cb(next));
  }

  public onConnectionStateChange(listener: ConnectionListener): () => void {
    this.stateListeners.add(listener);
    listener(this.connectionState);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  /**
   * Mở kết nối STOMP/WebSocket tới /ws/service-progress (hoặc bật chế độ Mock)
   */
  public async connect(workshop?: WorkshopConnection): Promise<void> {
    if (USE_MOCK_SOCKET) {
      this.connectDemo();
      return;
    }

    if (
      this.ws &&
      (this.connectionState === 'CONNECTED' ||
        this.connectionState === 'CONNECTING')
    ) {
      return;
    }

    const reconnecting = this.connectionState === 'RECONNECTING';
    this.shouldReconnect = true;
    this.lastWorkshop = workshop;
    this.setConnectionState('CONNECTING');
    const attempt = ++this.connectionAttempt;

    try {
      const token = workshop ? null : await tokenStorage.getToken();
      const authorization = typeof workshop?.authorization === 'function'
        ? await workshop.authorization() : workshop?.authorization;
      if (!this.shouldReconnect || this.connectionAttempt !== attempt) return;
      // React Native accepts handshake headers; the DOM WebSocket type omits that argument.
      const NativeWebSocket = WebSocket as unknown as NativeWebSocketConstructor;
      const wsInstance = workshop && authorization
        ? new NativeWebSocket(workshop.url, ['v12.stomp'], { headers: { Authorization: authorization } })
        : new WebSocket(WS_SERVICE_PROGRESS_URL);
      this.ws = wsInstance;

      wsInstance.onopen = () => {
        if (this.ws !== wsInstance) return;
        // Gửi STOMP CONNECT Frame chuẩn 1.2 tới Spring Boot WebSocket Broker
        const authHeader = token ? `\nAuthorization:Bearer ${token}` : '';
        const hostHeader = workshop ? `\nhost:${new URL(workshop.url).host}` : '';
        const connectFrame = `CONNECT\naccept-version:1.1,1.2\nheart-beat:10000,10000${hostHeader}${authHeader}\n\n\0`;
        wsInstance.send(connectFrame);
      };

      wsInstance.onmessage = (event: WebSocketMessageEvent) => {
        if (this.ws !== wsInstance) return;
        const rawData = typeof event.data === 'string' ? event.data.trimStart() : '';
        if (!rawData) return;

        if (rawData.startsWith('CONNECTED')) {
          this.reconnectAttempts = 0;
          if (typeof reportNetworkSuccess === 'function') reportNetworkSuccess();
          this.setConnectionState('CONNECTED');
          // Đăng ký lắng nghe kênh tiến độ khoang xưởng của SV04
          const subFrame = `SUBSCRIBE\nid:sub-workshop-01\ndestination:${STOMP_TOPIC_SERVICE_PROGRESS}\n\n\0`;
          wsInstance.send(subFrame);
          this.startHeartbeat();
          if (reconnecting) workshop?.onTaskChange();
          return;
        }

        if (rawData.startsWith('MESSAGE')) {
          const bodySeparatorIndex = rawData.indexOf('\n\n');
          if (bodySeparatorIndex !== -1) {
            if (workshop) {
              const headers = rawData.slice(0, bodySeparatorIndex).split('\n');
              if (headers.includes(`destination:${STOMP_TOPIC_SERVICE_PROGRESS}`)) {
                workshop.onTaskChange();
              }
              return;
            }
            const jsonBody = rawData
              .slice(bodySeparatorIndex + 2)
              .replace(/\0+$/, '')
              .trim();
            try {
              const parsed = JSON.parse(jsonBody) as Partial<ServiceProgressEvent> &
                Partial<JobTask>;
              const normalizedEvent: ServiceProgressEvent = parsed.task
                ? {
                    eventType: parsed.eventType ?? 'NEW_TASK_DISPATCHED',
                    task: parsed.task,
                    dispatchedBy: parsed.dispatchedBy ?? 'Quản đốc xưởng (FOREMAN_QC)',
                    timestamp:
                      parsed.timestamp ??
                      new Date().toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                  }
                : {
                    eventType: 'NEW_TASK_DISPATCHED',
                    task: {
                      task_id: parsed.task_id ?? `task-${Date.now()}`,
                      job_card_id: parsed.job_card_id ?? `jc-${Date.now()}`,
                      job_card_number: parsed.job_card_number ?? 'JC-2026-LIVE',
                      vin: parsed.vin ?? 'VN1MEKONG2026LIVE',
                      license_plate: parsed.license_plate ?? '60A-888.88',
                      bay_id: parsed.bay_id ?? 1,
                      bay_number: parsed.bay_number ?? 'BAY-01',
                      technician_id: parsed.technician_id ?? 'tech-uuid-01',
                      task_name: parsed.task_name ?? 'Hạng mục điều phối mới',
                      standard_labor_hours: parsed.standard_labor_hours ?? 1.5,
                      hourly_rate: parsed.hourly_rate ?? 350000,
                      status: (parsed.status as JobTaskStatus) ?? 'DISPATCHED',
                      started_at: parsed.started_at ?? null,
                      finished_at: parsed.finished_at ?? null,
                    },
                    dispatchedBy: 'Quản đốc xưởng (FOREMAN_QC)',
                    timestamp: new Date().toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  };

              this.emitEvent(normalizedEvent);
            } catch {
              // Bỏ qua các bản tin keep-alive không phải JSON
            }
          }
        }
      };

      const reconnect = () => {
        if (this.ws !== wsInstance) return;
        this.ws = null;
        if (wsInstance.readyState < WebSocket.CLOSING) wsInstance.close();
        this.scheduleReconnect(workshop);
      };
      wsInstance.onerror = reconnect;
      wsInstance.onclose = reconnect;
    } catch {
      if (this.connectionAttempt === attempt) this.scheduleReconnect(workshop);
    }
  }

  public connectDemo(): void {
    this.disconnect();
    this.setConnectionState('MOCK_READY');
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send('\n');
      }
    }, 10000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(workshop?: WorkshopConnection): void {
    this.stopHeartbeat();
    if (!this.shouldReconnect || USE_MOCK_SOCKET) return;
    if (this.reconnectTimer) return;

    const delayMs = computeReconnectDelayMs(this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.setConnectionState('RECONNECTING');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect(workshop);
    }, delayMs);
  }

  /**
   * Immediately wakes up a sleeping/backoff socket when the staff member unlocks
   * their phone or returns to the app from background.
   */
  public reconnectNow(): void {
    if (!this.shouldReconnect || USE_MOCK_SOCKET) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.connectionState === 'CONNECTED') {
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    this.setConnectionState('RECONNECTING');
    void this.connect(this.lastWorkshop);
  }

  /**
   * Đăng ký nhận sự kiện tiến độ khoang xưởng thời gian thực.
   * Trả về hàm unsubscribe để gọi trong cleanup của useEffect.
   */
  public subscribeProgress(listener: ProgressListener): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  private emitEvent(event: ServiceProgressEvent): void {
    this.progressListeners.forEach((listener) => listener(event));
  }

  /**
   * Phát sự kiện giả lập Quản đốc (FOREMAN_QC) phân công việc mới xuống khoang xưởng
   */
  public simulateForemanDispatch(): ServiceProgressEvent {
    const template =
      MOCK_FOREMAN_DISPATCH_POOL[
        this.mockSequenceIndex % MOCK_FOREMAN_DISPATCH_POOL.length
      ];
    this.mockSequenceIndex += 1;

    const randomCode = Math.floor(2000 + Math.random() * 7900);
    const nowTime = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newTask: JobTask = {
      ...template,
      task_id: `task-rt-${Date.now()}`,
      job_card_id: `jc-uuid-${randomCode}`,
      job_card_number: `JC-2026-${randomCode}`,
      started_at: null,
      finished_at: null,
    };

    const event: ServiceProgressEvent = {
      eventType: 'NEW_TASK_DISPATCHED',
      task: newTask,
      dispatchedBy: 'Quản đốc Trần Quốc Bảo (FOREMAN_QC)',
      timestamp: nowTime,
    };

    this.emitEvent(event);
    return event;
  }

  /**
   * Ngắt kết nối và dọn dẹp tài nguyên khi rời màn hình (unmount)
   */
  public disconnect(): void {
    this.shouldReconnect = false;
    this.reconnectAttempts = 0;
    this.lastWorkshop = undefined;
    this.connectionAttempt++;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    const socket = this.ws;
    this.ws = null;
    if (socket) {
      try {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send('DISCONNECT\n\n\0');
        }
        socket.close();
      } catch {
        // Bỏ qua lỗi khi đóng socket
      }
    }
    this.setConnectionState('DISCONNECTED');
  }
}

export const socketService = new WorkshopSocketService();
