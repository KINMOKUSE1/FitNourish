package com.fitnourish.library;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FoodLibraryRepository extends JpaRepository<FoodLibraryItem, String> {
    Optional<FoodLibraryItem> findByName(String name);
    List<FoodLibraryItem> findByEnabledOrderByCreatedAtAsc(boolean enabled);
}
