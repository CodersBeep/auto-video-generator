FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml lombok.config ./
COPY src src
RUN ./mvnw -B -DskipTests package && cp target/*.jar /service.jar

FROM eclipse-temurin:21-jdk-jammy
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core python3 python3-venv \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/video-python \
    && /opt/video-python/bin/pip install --no-cache-dir edge-tts==7.4.1
ENV PATH="/opt/video-python/bin:${PATH}" \
    STORAGE_BASE_DIR=/var/data \
    SPRING_PROFILES_ACTIVE=sqlite
WORKDIR /app
COPY --from=build /service.jar ./service.jar
COPY tools/stickman ./tools/stickman
RUN mkdir -p /var/data && ln -s /var/data storage
EXPOSE 10000
CMD ["sh", "-c", "export SERVER_PORT=${PORT:-10000}; exec java -Djava.awt.headless=true -jar service.jar"]
