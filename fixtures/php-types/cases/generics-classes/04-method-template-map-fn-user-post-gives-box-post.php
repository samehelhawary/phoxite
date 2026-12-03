<?php

// method template: map(fn(User): Post) gives Box<Post>

namespace Types;

$b = (new Box(new User()))->map(fn(User $u) => new Post());
$b->get()->/*|*/postOnly();
