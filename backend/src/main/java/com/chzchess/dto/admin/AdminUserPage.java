package com.chzchess.dto.admin;

import java.util.List;

public record AdminUserPage(List<AdminUserItem> items, int page, int totalPages, long totalElements) {}
