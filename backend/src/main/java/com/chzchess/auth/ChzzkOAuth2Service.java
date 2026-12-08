package com.chzchess.auth;

import com.chzchess.dto.auth.ChzzkTokenResponse;
import com.chzchess.dto.auth.ChzzkUserInfoResponse;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;

@Service
@Slf4j
public class ChzzkOAuth2Service {

    @Value("${chzzk.client-id:}")
    private String clientId;

    @Value("${chzzk.client-secret:}")
    private String clientSecret;

    @Value("${chzzk.redirect-uri:http://localhost:3000/callback}")
    private String redirectUri;

    private final RestClient apiRestClient;

    public ChzzkOAuth2Service() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(10));

        this.apiRestClient = RestClient.builder()
                .baseUrl("https://openapi.chzzk.naver.com")
                .requestFactory(requestFactory)
                .build();
    }

    public ChzzkTokenResponse getAccessToken(String code, String state) {
        Map<String, String> body = Map.of(
                "grantType", "authorization_code",
                "clientId", clientId,
                "clientSecret", clientSecret,
                "code", code,
                "state", state != null ? state : ""
        );

        try {
            return apiRestClient.post()
                    .uri("/auth/v1/token")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(ChzzkTokenResponse.class);
        } catch (RestClientResponseException e) {
            log.error("CHZZK token exchange failed: status={}, body={}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new IllegalArgumentException("치지직 토큰 발급에 실패했습니다: " + e.getStatusCode());
        }
    }

    public ChzzkTokenResponse refreshAccessToken(String refreshToken) {
        Map<String, String> body = Map.of(
                "grantType", "refresh_token",
                "clientId", clientId,
                "clientSecret", clientSecret,
                "refreshToken", refreshToken
        );

        try {
            return apiRestClient.post()
                    .uri("/auth/v1/token")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(ChzzkTokenResponse.class);
        } catch (RestClientResponseException e) {
            log.error("CHZZK token refresh failed: status={}, body={}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new IllegalArgumentException("치지직 토큰 갱신에 실패했습니다.");
        }
    }

    public ChzzkUserInfoResponse getUserInfo(String accessToken) {
        try {
            JsonNode userResponse = apiRestClient.get()
                    .uri("/open/v1/users/me")
                    .header("Authorization", "Bearer " + accessToken)
                    .header("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                    .retrieve()
                    .body(JsonNode.class);

            if (userResponse == null || userResponse.path("content").isMissingNode()) {
                throw new IllegalArgumentException("치지직 사용자 정보를 가져오지 못했습니다.");
            }

            JsonNode content = userResponse.path("content");
            String channelId = content.path("channelId").asText(null);
            String channelName = content.path("channelName").asText("CHZZK User");

            if (channelId == null || channelId.isBlank()) {
                throw new IllegalArgumentException("치지직 채널 ID가 비어 있습니다.");
            }

            String profileImageUrl = fetchChannelImageUrl(channelId);

            return ChzzkUserInfoResponse.builder()
                    .id(channelId)
                    .nickname(channelName)
                    .profileImageUrl(profileImageUrl)
                    .build();
        } catch (RestClientResponseException e) {
            log.error("CHZZK user info failed: status={}, body={}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new IllegalArgumentException("치지직 사용자 정보 조회에 실패했습니다: " + e.getStatusCode());
        }
    }

    /**
     * 로그인한 스트리머 계정으로 자기 채널 채팅에 메시지를 보낸다.
     * 치지직 개발자 센터에서 앱에 "채팅 메시지 쓰기" 권한(scope)이 있어야 한다.
     */
    public void sendChat(String accessToken, String message) {
        apiRestClient.post()
                .uri("/open/v1/chats/send")
                .header("Authorization", "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("message", message))
                .retrieve()
                .toBodilessEntity();
    }

    private String fetchChannelImageUrl(String channelId) {
        return fetchChannel(channelId)
                .map(ChzzkUserInfoResponse::getProfileImageUrl)
                .orElse("");
    }

    /** Client 인증으로 공개 채널 정보를 조회한다. 실패하면 빈 값을 돌려준다. */
    public Optional<ChzzkUserInfoResponse> fetchChannel(String channelId) {
        try {
            JsonNode channelResponse = apiRestClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/open/v1/channels")
                            .queryParam("channelIds", channelId)
                            .build())
                    .header("Client-Id", clientId)
                    .header("Client-Secret", clientSecret)
                    .header("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                    .retrieve()
                    .body(JsonNode.class);

            if (channelResponse != null) {
                JsonNode data = channelResponse.path("content").path("data");
                if (data.isArray() && !data.isEmpty()) {
                    JsonNode channel = data.get(0);
                    return Optional.of(ChzzkUserInfoResponse.builder()
                            .id(channelId)
                            .nickname(channel.path("channelName").asText(""))
                            .profileImageUrl(channel.path("channelImageUrl").asText(""))
                            .build());
                }
            }
        } catch (Exception e) {
            log.debug("Failed to fetch channel info for {}: {}", channelId, e.getMessage());
        }
        return Optional.empty();
    }

    public String getAuthorizationUrl(String state) {
        if (clientId == null || clientId.isBlank()) {
            throw new IllegalStateException("CHZZK_CLIENT_ID가 설정되지 않았습니다.");
        }
        return "https://chzzk.naver.com/account-interlock"
                + "?clientId=" + urlEncode(clientId)
                + "&redirectUri=" + urlEncode(redirectUri)
                + "&state=" + urlEncode(state);
    }

    private static String urlEncode(String value) {
        return URLEncoder.encode(value != null ? value : "", StandardCharsets.UTF_8);
    }
}
