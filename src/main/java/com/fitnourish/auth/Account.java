package com.fitnourish.auth;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "accounts")
public class Account {
    @Id
    public String id;
    public String username;
    public String passwordHash;
    public String role;
    public String displayName;
    public boolean enabled = true;
    public LocalDateTime createdAt = LocalDateTime.now();

    public Account() {}
}
