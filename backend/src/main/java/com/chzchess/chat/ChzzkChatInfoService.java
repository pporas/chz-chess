package com.chzchess.chat;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;

/**
 * 치지직 채팅 서버에 읽기 전용으로 접속하기 위한 정보(채팅 채널 ID, 채팅 액세스 토큰)를 조회한다.
 * 실제 채팅 웹소켓 연결은 스트리머의 브라우저에서 직접 맺는다.
 */
@Service
@Slf4j
public class ChzzkChatInfoService {

    private static final String USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

    private final RestClient chzzkClient = createClient("https://api.chzzk.naver.com");
    private final RestClient gameClient = createClient("https://comm-api.game.naver.com");

    private static RestClient createClient(String baseUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));
        return RestClient.builder()
                .baseUrl(baseUrl)
                .defaultHeader("User-Agent", USER_AGENT)
                .requestFactory(factory)
                .build();
    }

    public ChatConnectionInfo getConnectionInfo(String channelId) {
        String chatChannelId = fetchChatChannelId(channelId);
        try {
            JsonNode json = gameClient.get()
                    .uri("/nng_main/v1/chats/access-token?channelId={id}&chatType=STREAMING", chatChannelId)
                    .retrieve()
                    .body(JsonNode.class);
            String accessToken = json != null ? json.path("content").path("accessToken").asText(null) : null;
            if (accessToken == null || accessToken.isBlank()) {
                throw new IllegalStateException("채팅 접속 토큰을 받지 못했어요.");
            }
            return new ChatConnectionInfo(chatChannelId, accessToken);
        } catch (RestClientException e) {
            log.warn("CHZZK chat token request failed: {}", e.getMessage());
            throw new IllegalStateException("채팅 접속 토큰을 받지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
    }

    private String fetchChatChannelId(String channelId) {
        try {
            JsonNode json = chzzkClient.get()
                    .uri("/polling/v2/channels/{id}/live-status", channelId)
                    .retrieve()
                    .body(JsonNode.class);
            String chatChannelId = json != null ? json.path("content").path("chatChannelId").asText(null) : null;
            if (chatChannelId == null || chatChannelId.isBlank() || "null".equals(chatChannelId)) {
                throw new IllegalStateException("방송 채팅방을 찾지 못했어요. 방송을 켠 뒤 다시 시도해 주세요.");
            }
            return chatChannelId;
        } catch (RestClientException e) {
            log.warn("CHZZK live-status request failed for {}: {}", channelId, e.getMessage());
            throw new IllegalStateException("치지직 채널 정보를 불러오지 못했어요.");
        }
    }

    public record ChatConnectionInfo(String chatChannelId, String accessToken) {}
}
