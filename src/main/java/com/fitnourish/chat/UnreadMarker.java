package com.fitnourish.chat;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "unread_markers")
public class UnreadMarker {
    @Id
    public String id;
    public String accountId;
    public String messageId;
    public LocalDateTime readAt;
    public LocalDateTime createdAt = LocalDateTime.now();

    public UnreadMarker() {}
}
