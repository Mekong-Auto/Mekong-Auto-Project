# syntax=docker/dockerfile:1.7
# =============================================================================
# MEKONG AUTO 3S - API GATEWAY DOCKERFILE (Java 21 LTS + Spring Cloud Gateway)
# Build context: ../../backend
# =============================================================================
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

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
    find /root/.m2/repository -name '*.lastUpdated' -delete 2>/dev/null || true; \
    mvn -B -Dmaven.artifact.threads=2 -pl common-library -am install -DskipTests \
    && mvn -B -Dmaven.artifact.threads=2 -pl api-gateway dependency:go-offline

COPY api-gateway/src ./api-gateway/src
RUN --mount=type=cache,id=maven-repo,target=/root/.m2,sharing=locked \
    find /root/.m2/repository -name '*.lastUpdated' -delete 2>/dev/null || true; \
    mvn -B -Dmaven.artifact.threads=2 -pl api-gateway -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache curl tzdata \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

ENV TZ=Asia/Ho_Chi_Minh

COPY --from=build --chown=appuser:appgroup /build/api-gateway/target/api-gateway-*.jar app.jar
USER appuser

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD sh -c 'code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/health); [ "$code" = "200" ]'

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
