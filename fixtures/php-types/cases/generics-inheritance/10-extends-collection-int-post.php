<?php

// @extends Collection<int, Post>

namespace Types;

/** @extends Collection<int, Post> */
class PostCollection extends Collection {}
(new PostCollection([]))->first()->/*|*/postOnly();
