package com.fitnourish.admin;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "exercises")
public class Exercise {
    @Id
    public String id;
    public String name;
    public boolean enabled = true;
    public LocalDateTime createdAt = LocalDateTime.now();

    public Exercise() {}
}
