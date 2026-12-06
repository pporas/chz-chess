package com.chzchess.chat;

import com.chzchess.dto.chat.ChatMessage;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.function.Consumer;

@Service
@RequiredArgsConstructor
@Slf4j
public class ChzzkChatService {

    @Value("${chzzk.client-id}")
    private String clientId;

    @Value("${chzzk.client-secret}")
    private String clientSecret;

    @Value("${chzzk.api.chat-url}")
    private String chatUrl;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final WebClient webClient = WebClient.builder()
            .baseUrl("https://api.chzzk.naver.com")
            .build();

    private WebSocket webSocket;
    private String accessToken;
    private Consumer<ChatMessage> messageHandler;

    @PostConstruct
    public void init() {
        // Initialize chat connection when needed
    }

    @PreDestroy
    public void disconnect() {
        if (webSocket != null) {
            webSocket.sendClose(WebSocket.NORMAL_CLOSURE, "Server shutdown").join();
        }
    }

    public Mono<String> getChatAccessToken(Long channelId) {
        return webClient.post()
                .uri(uriBuilder -> uriBuilder
                        .path("/service/v1/channels/{channelId}/chat/access-token")
                        .build(channelId))
                .header("Authorization", "Bearer " + getServiceAccessToken())
                .retrieve()
                .bodyToMono(JsonNode.class)
                .map(json -> json.path("content").path("accessToken").asText())
                .doOnSuccess(token -> this.accessToken = token)
                .doOnError(error -> log.error("Failed to get chat access token: {}", error.getMessage()));
    }

    private String getServiceAccessToken() {
        // This would use client credentials flow to get service access token
        // For now, return a placeholder - implement based on CHZZK API docs
        return "service-access-token";
    }

    public void connectToChat(Long channelId, String accessToken, Consumer<ChatMessage> handler) {
        this.messageHandler = handler;
        this.accessToken = accessToken;

        String wsUrl = String.format("%s/chat?channelId=%d&accessToken=%s", chatUrl, channelId, accessToken);

        try {
            WebSocket.Client client = java.net.http.HttpClient.newBuilder()
                    .build()
                    .newWebSocketBuilder()
                    .buildAsync(new URI(wsUrl), new ChatWebSocketListener())
                    .join();

            this.webSocket = client;
            log.info("Connected to CHZZK chat for channel: {}", channelId);
        } catch (Exception e) {
            log.error("Failed to connect to CHZZK chat: {}", e.getMessage());
        }
    }

    public void sendChatMessage(Long channelId, String message) {
        if (webSocket != null) {
            try {
                ChatMessage chatMessage = ChatMessage.builder()
                        .messageType("chat")
                        .content(message)
                        .timestamp(System.currentTimeMillis())
                        .build();

                String json = objectMapper.writeValueAsString(chatMessage);
                webSocket.sendText(json, true);
            } catch (Exception e) {
                log.error("Failed to send chat message: {}", e.getMessage());
            }
        }
    }

    public void sendGameMove(Long channelId, ChatMessage.MoveData moveData) {
        if (webSocket != null) {
            try {
                ChatMessage chatMessage = ChatMessage.builder()
                        .messageType("move")
                        .moveData(moveData)
                        .timestamp(System.currentTimeMillis())
                        .build();

                String json = objectMapper.writeValueAsString(chatMessage);
                webSocket.sendText(json, true);
            } catch (Exception e) {
                log.error("Failed to send game move: {}", e.getMessage());
            }
        }
    }

    private class ChatWebSocketListener implements WebSocket.Listener {
        @Override
        public void onOpen(WebSocket webSocket) {
            log.info("CHZZK chat WebSocket opened");
            webSocket.request(1);
        }

        @Override
        public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
            try {
                JsonNode json = objectMapper.readTree(data.toString());
                String messageType = json.path("msgType").asText();

                if ("chat".equals(messageType) || "donation".equals(messageType)) {
                    ChatMessage message = ChatMessage.builder()
                            .messageType(messageType)
                            .userId(json.path("userIdHash").asText())
                            .nickname(json.path("nickname").asText())
                            .profileImageUrl(json.path("profileImageUrl").asText())
                            .content(json.path("msg").asText())
                            .timestamp(json.path("msgTime").asLong())
                            .build();

                    if (messageHandler != null) {
                        messageHandler.accept(message);
                    }
                } else if ("system".equals(messageType)) {
                    log.debug("System message: {}", json.path("msg").asText());
                }

            } catch (Exception e) {
                log.error("Failed to parse chat message: {}", e.getMessage());
            }
            return webSocket.request(1);
        }

        @Override
        public void onError(WebSocket webSocket, Throwable error) {
            log.error("CHZZK chat WebSocket error: {}", error.getMessage());
        }

        @Override
        public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
            log.info("CHZZK chat WebSocket closed: {} - {}", statusCode, reason);
            return CompletableFuture.completedFuture(null);
        }
    }
}