# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - FINANCE SERVICE DOCKERFILE (Java 21 LTS + Spring Boot)
# Build context: ../../backend
# Port: 8086 | Health: GET /health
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
    && mvn-ci -pl finance-service dependency:go-offline

COPY finance-service/src ./finance-service/src
RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked \
    mvn-ci -pl finance-service -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache tzdata \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

ENV TZ=Asia/Ho_Chi_Minh

COPY --from=build --chown=appuser:appgroup /build/finance-service/target/finance-service-*.jar app.jar
USER appuser

EXPOSE 8086

HEALTHCHECK --interval=15s --timeout=5s --start-period=35s --retries=5 \
  CMD timeout 3 sh -c 'status=$(printf "GET /health HTTP/1.1\r\nHost: 127.0.0.1:8086\r\nConnection: close\r\n\r\n" | nc -w 3 127.0.0.1 8086 | head -n 1 | tr -d "\r"); case "$status" in "HTTP/1.1 200"|"HTTP/1.1 200 "*|"HTTP/1.0 200"|"HTTP/1.0 200 "*) exit 0 ;; *) exit 1 ;; esac'

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
