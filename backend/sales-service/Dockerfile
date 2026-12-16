# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - SALES SERVICE DOCKERFILE (Java 21 LTS + Spring Boot)
# Build context: ../../backend
# =============================================================================
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

RUN printf '%s\n' \
      '<settings><mirrors><mirror>' \
      '<id>central</id>' \
      '<name>Google Maven Central Mirror</name>' \
      '<url>https://maven-central.storage-download.googleapis.com/maven2</url>' \
      '<mirrorOf>central</mirrorOf>' \
      '</mirror></mirrors></settings>' > /tmp/mvn-mirror.xml \
    && printf '%s\n' \
      '#!/bin/sh' \
      'set -eu' \
      'clean_stale() { find /root/.m2/repository -name "*.lastUpdated" -delete 2>/dev/null || true; }' \
      'OPTS="-B -ntp -Dmaven.artifact.threads=2 -Daether.connector.http.retryHandler.count=5 -Daether.transport.http.connectTimeout=30000 -Daether.transport.http.requestTimeout=120000"' \
      'clean_stale' \
      'if mvn $OPTS -s /tmp/mvn-mirror.xml "$@"; then exit 0; fi' \
      'echo "WARN: Google Maven Central mirror failed; retrying against Maven Central..." >&2' \
      'sleep 3; clean_stale' \
      'if mvn $OPTS "$@"; then exit 0; fi' \
      'echo "WARN: Maven Central retry failed; final retry via Google mirror..." >&2' \
      'sleep 5; clean_stale' \
      'mvn $OPTS -s /tmp/mvn-mirror.xml "$@"' > /usr/local/bin/mvn-ci \
    && chmod +x /usr/local/bin/mvn-ci

# 1. Copy toàn bộ pom.xml và common-library trước để tận dụng Docker Layer Cache
COPY pom.xml ./pom.xml
COPY common-library/pom.xml ./common-library/pom.xml
COPY api-gateway/pom.xml ./api-gateway/pom.xml
COPY identity-service/pom.xml ./identity-service/pom.xml
COPY sales-service/pom.xml ./sales-service/pom.xml
COPY vehicle-service/pom.xml ./vehicle-service/pom.xml
COPY workshop-service/pom.xml ./workshop-service/pom.xml
COPY parts-service/pom.xml ./parts-service/pom.xml
COPY finance-service/pom.xml ./finance-service/pom.xml
COPY common-library/src ./common-library/src

RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked \
    mvn-ci -pl common-library -am install -DskipTests \
    && mvn-ci -pl sales-service dependency:go-offline

# 2. Copy mã nguồn của dịch vụ và đóng gói JAR (dùng luôn common-library đã cài sẵn trong cache)
COPY sales-service/src ./sales-service/src
RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked \
    mvn-ci -pl sales-service -am package -DskipTests

# -----------------------------------------------------------------------------
# Runtime Image gọn nhẹ, chạy bằng tài khoản thường (non-root)
# -----------------------------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache tzdata \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

ENV TZ=Asia/Ho_Chi_Minh

COPY --from=build --chown=appuser:appgroup /build/sales-service/target/sales-service-*.jar app.jar
USER appuser

# Port nội bộ cố định 8082; đổi port host bằng mapping (vd. -p 18082:8082).
EXPOSE 8082

# Chỉ HTTP 200 đúng chuẩn mới đạt (không khớp 2000/302/4xx/5xx); timeout 3s (< timeout 5s bên ngoài).
HEALTHCHECK --interval=15s --timeout=5s --start-period=35s --retries=5 \
  CMD timeout 3 sh -c 'status=$(printf "GET /health HTTP/1.1\r\nHost: 127.0.0.1:8082\r\nConnection: close\r\n\r\n" | nc -w 3 127.0.0.1 8082 | head -n 1 | tr -d "\r"); case "$status" in "HTTP/1.1 200"|"HTTP/1.1 200 "*|"HTTP/1.0 200"|"HTTP/1.0 200 "*) exit 0 ;; *) exit 1 ;; esac'

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
