<?php

// indexed access T[K] on a shape alias
// absent: userOnly

namespace Types;

/**
 * @template K of 'user'|'post'
 * @param K $key
 * @return array{user: User, post: Post}[K]
 */
function part(string $key): mixed { return anything(); }
part('post')->/*|*/postOnly();
