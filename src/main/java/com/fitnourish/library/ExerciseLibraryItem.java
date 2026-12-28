package com.fitnourish.library;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "exercise_library")
public class ExerciseLibraryItem {
    @Id
    public String id;
    public String name;
    public String category;
    public Integer defaultSets;
    public Integer defaultReps;
    public boolean enabled = true;
    public LocalDateTime createdAt = LocalDateTime.now();

    public ExerciseLibraryItem() {}
}
