package com.chzchess.auth;

import com.chzchess.dto.auth.ChzzkTokenResponse;
import com.chzchess.dto.auth.ChzzkUserInfoResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

@Service
@RequiredArgsConstructor
@Slf4j
public class ChzzkOAuth2Service {

    @Value("${chzzk.client-id}")
    private String clientId;

    @Value("${chzzk.client-secret}")
    private String clientSecret;

    @Value("${chzzk.redirect-uri}")
    private String redirectUri;

    @Value("${chzzk.api.base-url}")
    private String apiBaseUrl;

    private final WebClient webClient = WebClient.builder()
            .baseUrl("https://accounts.chzzk.naver.com")
            .build();

    private final WebClient apiWebClient = WebClient.builder()
            .baseUrl("https://openapi.chzzk.naver.com")
            .build();

    public Mono<ChzzkTokenResponse> getAccessToken(String code) {
        MultiValueMap<String, String> formData = new LinkedMultiValueMap<>();
        formData.add("grant_type", "authorization_code");
        formData.add("client_id", clientId);
        formData.add("client_secret", clientSecret);
        formData.add("redirect_uri", redirectUri);
        formData.add("code", code);

        return webClient.post()
                .uri("/oauth2/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .bodyValue(formData)
                .retrieve()
                .bodyToMono(ChzzkTokenResponse.class)
                .doOnSuccess(response -> log.debug("CHZZK token response received"))
                .doOnError(error -> log.error("CHZZK token error: {}", error.getMessage()));
    }

    public Mono<ChzzkTokenResponse> refreshAccessToken(String refreshToken) {
        MultiValueMap<String, String> formData = new LinkedMultiValueMap<>();
        formData.add("grant_type", "refresh_token");
        formData.add("client_id", clientId);
        formData.add("client_secret", clientSecret);
        formData.add("refresh_token", refreshToken);

        return webClient.post()
                .uri("/oauth2/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .bodyValue(formData)
                .retrieve()
                .bodyToMono(ChzzkTokenResponse.class);
    }

    public Mono<ChzzkUserInfoResponse> getUserInfo(String accessToken) {
        return apiWebClient.get()
                .uri("/v1/users/me")
                .header("Authorization", "Bearer " + accessToken)
                .retrieve()
                .bodyToMono(ChzzkUserInfoResponse.class)
                .doOnSuccess(response -> log.debug("CHZZK user info: {}", response.getNickname()))
                .doOnError(error -> log.error("CHZZK user info error: {}", error.getMessage()));
    }

    public String getAuthorizationUrl(String state) {
        return String.format(
                "https://accounts.chzzk.naver.com/oauth2/authorize?response_type=code&client_id=%s&redirect_uri=%s&scope=openid,profile,email&state=%s",
                clientId, redirectUri, state
        );
    }
}