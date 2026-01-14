FROM oven/bun:1
WORKDIR /app
COPY package.json .
RUN bun install
COPY src ./src
# Expose port 3000
EXPOSE 3000
# Run the app
CMD ["bun", "run", "src/index.ts"]