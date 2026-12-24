import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { createQuotation, listLeadQuotations, submitQuotation } from '../services/quotations';
import {
  assignTestDriveStaff,
  createTestDrive,
  listLeadTestDrives,
  listTestDrives,
  patchTestDrive,
  uploadTestDriveLicenseImage,
  updateTestDriveFeedback,
  updateTestDriveStatus,
} from '../services/test-drives';
import type {
  CreateQuotationRequest,
  CreateTestDriveRequest,
  LicenseImageUploadResponse,
  PatchTestDriveRequest,
  TestDriveStatus,
} from '../types';

const testDriveListKey = (userId?: string) => ['sales', 'test-drives', userId] as const;

export function useTestDrives(enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: testDriveListKey(user?.id),
    enabled: Boolean(
      enabled && session?.accessToken && !session.accessToken.startsWith('demo.'),
    ),
    refetchInterval: enabled ? 30_000 : false,
    queryFn: () => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để tải lịch lái thử.');
      }
      return listTestDrives(session.accessToken);
    },
  });
}

export function useCreateTestDrive() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateTestDriveRequest) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để đặt lịch lái thử.');
      }
      return createTestDrive(request, session.accessToken);
    },
    onSuccess: async (appointment) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: testDriveListKey(user?.id) }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-test-drives', user?.id, appointment.leadId],
        }),
      ]);
    },
  });
}

export function usePatchTestDrive() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, request }: { id: string; request: PatchTestDriveRequest }) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để chỉnh sửa lịch lái thử.');
      }
      return patchTestDrive(id, request, session.accessToken);
    },
    onSuccess: async (appointment) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: testDriveListKey(user?.id) }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-test-drives', user?.id, appointment.leadId],
        }),
      ]);
    },
  });
}

export function useUploadTestDriveLicenseImage() {
  const { session } = useAuth();

  return useMutation({
    mutationFn: ({ leadId, file }: { leadId: string; file: File }): Promise<LicenseImageUploadResponse> => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để tải ảnh giấy phép lái xe lên.');
      }
      return uploadTestDriveLicenseImage(leadId, file, session.accessToken);
    },
  });
}

export function useUpdateTestDriveStatus() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TestDriveStatus }) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để cập nhật lịch lái thử.');
      }
      return updateTestDriveStatus(id, status, session.accessToken);
    },
    onSuccess: async (appointment) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: testDriveListKey(user?.id) }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-test-drives', user?.id, appointment.leadId],
        }),
      ]);
    },
  });
}

export function useUpdateTestDriveFeedback() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, feedbackNotes }: { id: string; feedbackNotes: string }) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để lưu phản hồi lái thử.');
      }
      return updateTestDriveFeedback(id, feedbackNotes, session.accessToken);
    },
    onSuccess: async (appointment) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: testDriveListKey(user?.id) }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-test-drives', user?.id, appointment.leadId],
        }),
      ]);
    },
  });
}

export function useAssignTestDriveStaff() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, salesStaffId }: { id: string; salesStaffId: string }) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để phân công lịch lái thử.');
      }
      return assignTestDriveStaff(id, salesStaffId, session.accessToken);
    },
    onSuccess: async (appointment) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: testDriveListKey(user?.id) }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-test-drives', user?.id, appointment.leadId],
        }),
      ]);
    },
  });
}

export function useLeadTestDrives(leadId: string | null, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-test-drives', user?.id, leadId],
    enabled: Boolean(enabled && leadId && session?.accessToken && !session.accessToken.startsWith('demo.')),
    queryFn: () => {
      if (!session?.accessToken || !leadId) throw new Error('Cần chọn khách hàng và đăng nhập để tải lịch lái thử.');
      return listLeadTestDrives(leadId, session.accessToken);
    },
  });
}

export function useCreateLeadTestDrive(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateTestDriveRequest) => {
      if (!session?.accessToken || !leadId || request.leadId !== leadId) {
        throw new Error('Lead đang chọn không hợp lệ để đặt lịch lái thử.');
      }
      return createTestDrive(request, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-test-drives', user?.id, leadId] }),
        queryClient.invalidateQueries({ queryKey: testDriveListKey(user?.id) }),
      ]);
    },
  });
}

export function useLeadQuotations(leadId: string | null, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-quotations', user?.id, leadId],
    enabled: Boolean(enabled && leadId && session?.accessToken && !session.accessToken.startsWith('demo.')),
    queryFn: () => {
      if (!session?.accessToken || !leadId) throw new Error('Cần chọn khách hàng và đăng nhập để tải báo giá.');
      return listLeadQuotations(leadId, session.accessToken);
    },
  });
}

export function useCreateLeadQuotation(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateQuotationRequest) => {
      if (!session?.accessToken || !leadId || request.leadId !== leadId) {
        throw new Error('Lead đang chọn không hợp lệ để tạo báo giá.');
      }
      return createQuotation(request, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-quotations', user?.id, leadId] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-approved-quotes', user?.id] }),
      ]);
    },
  });
}

export function useSubmitLeadQuotation(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (quotationId: string) => {
      if (!session?.accessToken || !leadId) {
        throw new Error('Cần chọn Lead và đăng nhập để trình duyệt báo giá.');
      }
      return submitQuotation(quotationId, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-quotations', user?.id, leadId],
        }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-approved-quotes', user?.id] }),
      ]);
    },
  });
}
