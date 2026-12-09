package com.fitnourish.profile;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "student_profiles")
public class StudentProfile {
    @Id
    public String id;
    public String studentId;
    public String goal;
    public String experience;
    public Integer sessionsPerWeek;
    public String equipment;
    public LocalDateTime updatedAt = LocalDateTime.now();

    public StudentProfile() {}
}
