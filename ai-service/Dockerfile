# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - AI SERVICE DOCKERFILE (FastAPI + scikit-learn 1.7.2)
# =============================================================================
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    TZ=Asia/Ho_Chi_Minh

WORKDIR /app

RUN printf 'Acquire::Retries "3";\n' > /etc/apt/apt.conf.d/80-retries \
    && apt-get update \
    && apt-get install -y --no-install-recommends tzdata \
    && rm -rf /var/lib/apt/lists/*

# 1. Tận dụng Docker Layer Cache: chỉ cài lại thư viện khi requirements.txt thay đổi
COPY requirements.txt .
RUN --mount=type=cache,id=pip-cache,target=/root/.cache/pip,sharing=locked \
    pip install --retries 5 --timeout 60 --upgrade pip \
    && pip install --retries 5 --timeout 60 -r requirements.txt

# 2. Chỉ copy mã nguồn API và mô hình đã huấn luyện (.joblib)
COPY app ./app
COPY models ./models

# 3. Tạo tài khoản thường (non-root) để chạy ứng dụng an toàn hơn
RUN adduser --disabled-password --gecos "" appuser \
    && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# 4. Kiểm tra readiness: model đã load và service sẵn sàng inference
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready', timeout=3)" || exit 1

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
