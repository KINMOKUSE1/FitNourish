package com.fitnourish.invitation;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "invitations")
public class Invitation {
    @Id
    public String id;
    public String coachId;
    public String studentUsername;
    @Column(unique = true)
    public String tokenHash;
    public String status;
    @Column(unique = true)
    public String activeStudent;
    public LocalDateTime expiresAt;
    public LocalDateTime acceptedAt;
    public LocalDateTime createdAt = LocalDateTime.now();

    public Invitation() {}
}
