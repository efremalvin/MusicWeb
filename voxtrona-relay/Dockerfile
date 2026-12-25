FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY tsconfig.json ./
COPY src ./src
RUN npm install -D typescript @types/node @types/express @types/cors @types/ws && npm run build
EXPOSE 8787
ENV PORT=8787
CMD ["node", "dist/index.js"]
