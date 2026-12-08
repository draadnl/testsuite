<?php

return [
    // Herd (php-fpm) kent de PATH van je shell niet, daarom het volledige pad.
    'node' => env('NODE_BINARY', 'node'),
];
