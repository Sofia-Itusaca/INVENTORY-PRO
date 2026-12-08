FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache vips
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
COPY migrations ./migrations
RUN mkdir -p /app/uploads
EXPOSE 3000
CMD ["npm", "start"]
