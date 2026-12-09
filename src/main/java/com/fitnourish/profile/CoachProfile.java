package com.fitnourish.profile;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "coach_profiles")
public class CoachProfile {
    @Id
    public String id;
    public String coachId;
    public String displayName;
    public String bio;
    public LocalDateTime updatedAt = LocalDateTime.now();

    public CoachProfile() {}
}
