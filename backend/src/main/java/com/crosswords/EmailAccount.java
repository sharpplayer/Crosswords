package com.crosswords;

import java.io.Serializable;
import java.util.UUID;

public record EmailAccount(UUID id, String email) implements Serializable {
}
