package com.fitnourish.relationship;

import jakarta.persistence.Column;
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

    // MVP2 增量列（migrations/002_mvp2.sql，ADR-002 方案 A）
    public String invitationId;
    public String replaceReason;
    @Column(unique = true)
    public String activeStudent;

    public CoachingRelationship() {}
}
