FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml lombok.config ./
COPY src src
RUN ./mvnw -B -DskipTests package && cp target/*.jar /service.jar

# The Remotion animator (tools/animator): dependencies installed against a pinned Node.
FROM node:22-bookworm-slim AS animator
WORKDIR /animator
COPY tools/animator/package.json tools/animator/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tools/animator ./
RUN npx tsc --noEmit

FROM eclipse-temurin:21-jdk-jammy
# Chrome headless shell libraries are for Remotion rendering.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core python3 python3-venv \
       libnss3 libdbus-1-3 libatk1.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 \
       libxcomposite1 libxdamage1 libatk-bridge2.0-0 libpango-1.0-0 libcairo2 libcups2 \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/video-python \
    && /opt/video-python/bin/pip install --no-cache-dir "anthropic<1" "faster-whisper<2" "google-auth[requests]<3"
ENV PATH="/opt/video-python/bin:${PATH}" \
    STORAGE_BASE_DIR=/var/data \
    SPRING_PROFILES_ACTIVE=sqlite \
    ANIMATOR_CONCURRENCY=1
WORKDIR /app
COPY --from=build /service.jar ./service.jar
COPY tools/stickman ./tools/stickman
COPY --from=animator /usr/local/bin/node /usr/local/bin/node
COPY --from=animator /animator ./tools/animator
# Downloads Chrome headless shell into the image so renders never fetch it at run time.
RUN cd tools/animator && node node_modules/@remotion/cli/remotion-cli.js browser ensure
RUN mkdir -p /var/data && ln -s /var/data storage
EXPOSE 10000
CMD ["sh", "-c", "export SERVER_PORT=${PORT:-10000}; exec java -Djava.awt.headless=true -jar service.jar"]
