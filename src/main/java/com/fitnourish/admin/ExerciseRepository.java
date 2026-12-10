package com.fitnourish.admin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ExerciseRepository extends JpaRepository<Exercise, String> {
    Optional<Exercise> findByName(String name);
    boolean existsByName(String name);
    List<Exercise> findAllByOrderByCreatedAtAsc();
}
