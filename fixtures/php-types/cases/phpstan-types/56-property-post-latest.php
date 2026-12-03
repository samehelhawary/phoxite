<?php

// @property Post $latest

namespace Types;

/** @property Post $latest */
class Magic {}
(new Magic())->latest->/*|*/postOnly();
