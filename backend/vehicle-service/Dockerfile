# Build context: ../../backend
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

RUN mvn -B -pl common-library -am install -DskipTests \
    && mvn -B -pl vehicle-service dependency:go-offline

COPY vehicle-service/src ./vehicle-service/src
RUN mvn -B -pl vehicle-service package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache curl tzdata \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

ENV TZ=Asia/Ho_Chi_Minh
COPY --from=build --chown=appuser:appgroup /build/vehicle-service/target/vehicle-service-*.jar app.jar
USER appuser

EXPOSE 8083
HEALTHCHECK --interval=15s --timeout=5s --start-period=35s --retries=5 \
  CMD curl -fsS http://localhost:8083/health > /dev/null || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
