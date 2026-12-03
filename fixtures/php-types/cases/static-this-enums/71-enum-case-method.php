<?php

// enum case method
// expect: statusOnly

namespace Types;

enum Status: string {
    case Open = 'open';
    public function statusOnly(): string { return ''; }
}
Status::Open->/*|*/statusOnly();
