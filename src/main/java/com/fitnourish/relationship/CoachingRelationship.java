package com.fitnourish.relationship;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "coaching_relationships")
public class CoachingRelationship {
    @Id
    public String id;
    public String coachId;
    public String studentId;
    public String status;
    public LocalDateTime createdAt = LocalDateTime.now();
    public LocalDateTime endedAt;

    public CoachingRelationship() {}
}
