FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

COPY . .

RUN mvn -pl workshop-service -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

COPY --from=build /build/workshop-service/target/workshop-service-*.jar app.jar

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
