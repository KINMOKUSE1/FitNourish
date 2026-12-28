package com.fitnourish.library;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ExerciseLibraryRepository extends JpaRepository<ExerciseLibraryItem, String> {
    Optional<ExerciseLibraryItem> findByName(String name);
    List<ExerciseLibraryItem> findByEnabledOrderByCreatedAtAsc(boolean enabled);
}
