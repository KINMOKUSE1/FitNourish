package com.fitnourish.photo;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDateTime;

@Entity
@Table(name = "photo_grants", uniqueConstraints = @UniqueConstraint(
        name = "uq_photo_grant_pair", columnNames = {"photo_id", "granted_to_id"}))
public class PhotoGrant {
    @Id
    public String id;
    public String photoId;
    public String grantedToId;
    public String status;
    public LocalDateTime grantedAt;
    public LocalDateTime revokedAt;
    public LocalDateTime createdAt = LocalDateTime.now();

    public PhotoGrant() {}
}
