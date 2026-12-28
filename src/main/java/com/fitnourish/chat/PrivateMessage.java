package com.fitnourish.chat;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "private_messages")
public class PrivateMessage {
    @Id
    public String id;
    public String studentId;
    public String coachId;
    public String senderId;
    public String content;
    public LocalDateTime createdAt = LocalDateTime.now();

    public PrivateMessage() {}
}
