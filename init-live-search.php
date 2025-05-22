<?php
/**
 * Plugin Name: Init Live Search
 * Plugin URI: https://inithtml.com/plugin/init-live-search/
 * Description: A fast, lightweight, and smart live search modal built with Vanilla JS and powered by the WordPress REST API.
 * Version: 1.3
 * Author: Init HTML
 * Author URI: https://inithtml.com/
 * Text Domain: init-live-search
 * Domain Path: /languages
 * Requires at least: 5.2
 * Tested up to: 6.8
 * Requires PHP: 7.4
 * License: GPLv2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 */

defined('ABSPATH') || exit;

// Main Constants (plugin-wide prefix)
define('INIT_PLUGIN_SUITE_LS_VERSION',        '1.3');
define('INIT_PLUGIN_SUITE_LS_SLUG',           'init-live-search');
define('INIT_PLUGIN_SUITE_LS_OPTION',         'init_plugin_suite_live_search_settings');
define('INIT_PLUGIN_SUITE_LS_NAMESPACE',      'initlise/v1');

define('INIT_PLUGIN_SUITE_LS_URL',            plugin_dir_url(__FILE__));
define('INIT_PLUGIN_SUITE_LS_PATH',           plugin_dir_path(__FILE__));
define('INIT_PLUGIN_SUITE_LS_ASSETS_URL',     INIT_PLUGIN_SUITE_LS_URL . 'assets/');
define('INIT_PLUGIN_SUITE_LS_ASSETS_PATH',    INIT_PLUGIN_SUITE_LS_PATH . 'assets/');
define('INIT_PLUGIN_SUITE_LS_TEMPLATES_PATH', INIT_PLUGIN_SUITE_LS_PATH . 'templates/');
define('INIT_PLUGIN_SUITE_LS_INCLUDES_PATH',  INIT_PLUGIN_SUITE_LS_PATH . 'includes/');

// Frontend Scripts & Styles
add_action('wp_enqueue_scripts', function () {
    $options = get_option(INIT_PLUGIN_SUITE_LS_OPTION, []);

    if (!isset($options['enqueue_css']) || $options['enqueue_css']) {
        wp_enqueue_style(
            'init-plugin-suite-live-search-style',
            INIT_PLUGIN_SUITE_LS_ASSETS_URL . 'css/style.css',
            [],
            INIT_PLUGIN_SUITE_LS_VERSION
        );
    }

    wp_enqueue_script(
        'init-plugin-suite-live-search-script',
        INIT_PLUGIN_SUITE_LS_ASSETS_URL . 'js/script.js',
        [],
        INIT_PLUGIN_SUITE_LS_VERSION,
        true
    );

    $debounce = !empty($options['debounce']) && is_numeric($options['debounce']) && $options['debounce'] > 0
        ? (int) $options['debounce']
        : 500;

    $suggested = isset($options['suggested_keywords']) && is_string($options['suggested_keywords'])
        ? array_values(array_filter(array_map('trim', explode(',', $options['suggested_keywords']))))
        : [];

    wp_localize_script('init-plugin-suite-live-search-script', 'InitPluginSuiteLiveSearch', [
        'api'         => esc_url_raw(rest_url(INIT_PLUGIN_SUITE_LS_NAMESPACE . '/search')),
        'debounce'    => $debounce,
        'nonce'       => wp_create_nonce('wp_rest'),
        'suggested'   => $suggested,
        'use_cache'   => !empty($options['use_cache']),
        'utm'         => isset($options['default_utm']) ? sanitize_text_field($options['default_utm']) : '',
        'quick_open'  => isset($options['quick_open']) ? (bool) $options['quick_open'] : true,
        'i18n'        => [
            'placeholder' => __('Type to search...', 'init-live-search'),
            'loading'     => __('Loading...', 'init-live-search'),
            'no_results'  => __('No results found.', 'init-live-search'),
            'error'       => __('Error loading results.', 'init-live-search'),
            'all'         => __('All', 'init-live-search'),
        ],
    ]);
});

// Required Includes
foreach (['rest-api.php', 'settings-page.php'] as $file) {
    $path = INIT_PLUGIN_SUITE_LS_INCLUDES_PATH . $file;
    if (file_exists($path)) {
        require_once $path;
    }
}

// Admin-Specific
if (is_admin()) {
    $file = INIT_PLUGIN_SUITE_LS_INCLUDES_PATH . 'ajax.php';
    if (file_exists($file)) {
        require_once $file;
    }
}
