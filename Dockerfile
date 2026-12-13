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
    && apt-get install -y --no-install-recommends curl espeak-ng ffmpeg fonts-dejavu-core git python3 python3-venv \
       libnss3 libdbus-1-3 libatk1.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 \
       libxcomposite1 libxdamage1 libatk-bridge2.0-0 libpango-1.0-0 libcairo2 libcups2 \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/video-python \
    && /opt/video-python/bin/pip install --no-cache-dir "anthropic<1" "faster-whisper<2" "google-auth[requests]<3"
# Ubuntu Jammy ships Python 3.10, within Prakriti's supported range.
RUN python3 -m venv /opt/prakriti-python \
    && /opt/prakriti-python/bin/pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch \
    && /opt/prakriti-python/bin/pip install --no-cache-dir \
       "prakriti-tts @ git+https://github.com/anand34577/prakriti.git@ceb053900777f357e82fb896eb62319d1a8ca38d" \
    && /opt/prakriti-python/bin/python -c 'from huggingface_hub import snapshot_download; snapshot_download("anand-k-maurya/prakriti-v1", allow_patterns=["config.json", "prakriti.safetensors", "voices/*", "voices.json", "lexicon.json"])'
# Use the standalone release so yt-dlp stays independent of the app's Python environment.
RUN case "$(dpkg --print-architecture)" in \
      amd64) asset=yt-dlp_linux; checksum=249ddb058234276bc449b9cd9492aad9f133bda5923c61a9e39983ae114ef17d ;; \
      arm64) asset=yt-dlp_linux_aarch64; checksum=fb847a2e4a9ddc8cf5fcfb4bb7f42ba8969ecf72068def0278074f9d300bd13c ;; \
      *) exit 1 ;; \
    esac \
    && curl -fsSL -A "auto-video-generator/1.0 (documentary cards)" \
       "https://github.com/yt-dlp/yt-dlp/releases/download/2026.11.23/$asset" -o /usr/local/bin/yt-dlp \
    && echo "$checksum  /usr/local/bin/yt-dlp" | sha256sum -c - \
    && chmod 0755 /usr/local/bin/yt-dlp \
    && /usr/local/bin/yt-dlp --version
ENV PATH="/opt/video-python/bin:${PATH}" \
    PRAKRITI_PYTHON=/opt/prakriti-python/bin/python \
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
