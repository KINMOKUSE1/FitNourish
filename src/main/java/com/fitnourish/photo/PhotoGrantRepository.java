package com.fitnourish.photo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PhotoGrantRepository extends JpaRepository<PhotoGrant, String> {
    List<PhotoGrant> findByPhotoIdOrderByCreatedAtAsc(String photoId);
    Optional<PhotoGrant> findFirstByPhotoIdAndGrantedToId(String photoId, String grantedToId);
    List<PhotoGrant> findByGrantedToIdAndStatusOrderByCreatedAtAsc(String grantedToId, String status);
}
