FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

COPY . .

RUN mvn -pl parts-service -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Cài đặt curl phục vụ healthcheck
RUN apk add --no-cache curl

COPY --from=build /build/parts-service/target/parts-service-*.jar app.jar

EXPOSE 8085

HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD curl -f http://localhost:8085/api/v1/parts/health || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
