FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY src ./src
COPY public ./public
ENV NODE_ENV=production PORT=3020 DATA_DIR=/data
VOLUME ["/data"]
EXPOSE 3020
USER node
CMD ["node", "server.js"]
