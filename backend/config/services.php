<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'openai' => [
        'key' => env('OPENROUTER_API_KEY') ?: env('OPENAI_API_KEY'),
        'base_url' => env('OPENROUTER_API_KEY')
            ? env('OPENROUTER_BASE_URL', 'https://openrouter.ai/api/v1')
            : env('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
        'model' => env('OPENROUTER_MODEL', env('OPENAI_MODEL', env('OPENROUTER_API_KEY') ? 'openai/gpt-4.1-mini' : 'gpt-6.2-sol')),
        'timeout' => (int) env('OPENAI_TIMEOUT', 40),
        'max_output_tokens' => (int) env('OPENAI_MAX_OUTPUT_TOKENS', 600),
        'input_cost_per_million' => (float) (env('OPENROUTER_API_KEY')
            ? env('OPENROUTER_INPUT_COST_PER_MILLION', 0.4)
            : env('OPENAI_INPUT_COST_PER_MILLION', 2)),
        'output_cost_per_million' => (float) (env('OPENROUTER_API_KEY')
            ? env('OPENROUTER_OUTPUT_COST_PER_MILLION', 1.6)
            : env('OPENAI_OUTPUT_COST_PER_MILLION', 10)),
    ],

];
