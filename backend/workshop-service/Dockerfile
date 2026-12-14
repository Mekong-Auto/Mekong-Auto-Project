# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - WORKSHOP SERVICE DOCKERFILE (Java 21 LTS + Spring Boot)
# Build context: ../../backend
# =============================================================================
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

# 1. Copy toàn bộ file cấu hình pom.xml và common-library trước để tận dụng Docker Layer Cache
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

# Cài đặt common-library và tải sẵn thư viện phụ thuộc của workshop-service vào cache
RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked \
    find /root/.m2/repository -name '*.lastUpdated' -delete 2>/dev/null || true; \
    mvn -B -Dmaven.artifact.threads=2 -pl common-library -am install -DskipTests \
    && mvn -B -Dmaven.artifact.threads=2 -pl workshop-service dependency:go-offline

# 2. Copy mã nguồn workshop-service và đóng gói file JAR (dùng luôn common-library đã cài sẵn trong cache)
COPY workshop-service/src ./workshop-service/src
RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked \
    find /root/.m2/repository -name '*.lastUpdated' -delete 2>/dev/null || true; \
    mvn -B -Dmaven.artifact.threads=2 -pl workshop-service -am package -DskipTests

# -----------------------------------------------------------------------------
# Giai đoạn chạy thực tế (Runtime Image gọn nhẹ, chạy bằng user không phải root)
# -----------------------------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Cài curl phục vụ HEALTHCHECK, tzdata cho múi giờ Việt Nam và tạo user thường (non-root)
RUN apk add --no-cache curl tzdata \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

ENV TZ=Asia/Ho_Chi_Minh

COPY --from=build --chown=appuser:appgroup /build/workshop-service/target/workshop-service-*.jar app.jar
USER appuser

EXPOSE 8084

# Kiểm tra cổng 8084 đã sẵn sàng phản hồi HTTP (200 nếu công khai, 401 khi Spring Security đang bật)
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD sh -c 'code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8084/); [ "$code" = "200" ] || [ "$code" = "401" ]'

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
