<?php
// Handle AJAX: Generate suggested keywords from post titles

if ( ! defined( 'ABSPATH' ) ) exit;

add_action('wp_ajax_init_plugin_suite_live_search_generate_keywords', 'init_plugin_suite_live_search_generate_keywords');

function init_plugin_suite_live_search_generate_keywords() {
    if (!current_user_can('manage_options')) {
        wp_send_json_error('Unauthorized', 403);
    }

    $options = get_option('init_plugin_suite_live_search_settings', []);
    $post_types = !empty($options['post_types']) ? (array) $options['post_types'] : ['post'];

    $query = new WP_Query([
        'post_type'      => $post_types,
        'posts_per_page' => -1,
    ]);

    $all_post_title = '';
    if ($query->have_posts()) {
        while ($query->have_posts()) {
            $query->the_post();
            $all_post_title .= get_the_title() . ' ';
        }
    }
    wp_reset_postdata();

    if (!empty($all_post_title)) {
        $all_post_title = mb_strtolower(trim($all_post_title));
        $all_post_title = preg_replace('~[^\pL\d\s]+~u', '', $all_post_title);
        $all_post_title = preg_replace('/\s+/', ' ', $all_post_title);

        $title_arr = explode(' ', $all_post_title);

        $keyword_arr = [];
        for ($i = 0; $i < count($title_arr) - 1; $i++) {
            $bigram = $title_arr[$i] . ' ' . $title_arr[$i + 1];
            $keyword_arr[] = $bigram;
        }

        $counts = array_count_values($keyword_arr);

        uksort($counts, function($a, $b) use ($counts) {
            $count_diff = $counts[$b] <=> $counts[$a];
            if ($count_diff !== 0) return $count_diff;
            return mb_strlen($b) <=> mb_strlen($a);
        });

        $locale = get_locale();

        if ($locale === 'vi' || strpos($locale, 'vi_') === 0) {
            $stop_words = ['là gì', 'và các', 'có thể', 'với các', 'là một', 'trong khi'];
        } else {
            $stop_words = ['what is', 'and the', 'can be', 'with the', 'this is', 'while the'];
        }

        $stop_words = apply_filters('init_plugin_suite_live_search_stop_words', $stop_words, $locale);

        $filtered_keywords = [];
        foreach ($counts as $keyword => $count) {
            if (in_array($keyword, $stop_words)) continue;
            $filtered_keywords[] = $keyword;
            if (count($filtered_keywords) >= 35) break;
        }

        if (!empty($filtered_keywords)) {
            shuffle($filtered_keywords);
            $random_keywords = array_slice($filtered_keywords, 0, 7);

            wp_send_json_success(implode(', ', $random_keywords));
        }
    }

    wp_send_json_error('No keywords found');
}
