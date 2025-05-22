<?php
if ( ! defined( 'ABSPATH' ) ) exit;

add_action('rest_api_init', function () {
    register_rest_route('initlise/v1', '/search', [
        'methods'             => 'GET',
        'callback'            => 'init_plugin_suite_live_search_search',
        'permission_callback' => '__return_true',
    ]);
});

function init_plugin_suite_live_search_search($request) {
    global $wpdb;

    $term = sanitize_text_field($request->get_param('term'));
    if (!$term || strlen($term) < 2) {
        return rest_ensure_response([]);
    }

    $options = get_option('init_plugin_suite_live_search_settings', []);
    $post_types = !empty($options['post_types']) && is_array($options['post_types'])
        ? array_map('sanitize_key', $options['post_types'])
        : ['post'];

    if (empty($post_types)) {
        return rest_ensure_response([]);
    }

    $limit = !empty($options['max_results']) && is_numeric($options['max_results']) && $options['max_results'] > 0
        ? (int) $options['max_results']
        : 10;

    $search_mode = isset($options['search_mode']) ? $options['search_mode'] : 'title_content';
    $like = '%' . $wpdb->esc_like($term) . '%';
    $placeholders = implode(', ', array_fill(0, count($post_types), '%s'));

    $cache_key = 'init_plugin_suite_live_search_' . md5($term . serialize($post_types) . $search_mode . $limit);
    $post_ids = wp_cache_get($cache_key, 'init_plugin_suite_live_search');

    if ($post_ids === false) {
        $post_ids = init_plugin_suite_live_search_get_post_ids_by_mode($wpdb, $term, $like, $post_types, $placeholders, $search_mode, $limit);

        $use_fallback = apply_filters(
            'init_plugin_suite_live_search_enable_fallback',
            !isset($options['enable_fallback']) || $options['enable_fallback'],
            $term,
            $request
        );

        if ($use_fallback) {
            $words = preg_split('/\s+/', trim($term));
            $cut_attempts = 0;
            while (
                count($post_ids) < floor($limit / 2)
                && count($words) > 3
                && $cut_attempts < 4
            ) {
                array_pop($words);
                $new_term = implode(' ', $words);
                $like_new = '%' . $wpdb->esc_like($new_term) . '%';
                $post_ids = init_plugin_suite_live_search_get_post_ids_by_mode($wpdb, $new_term, $like_new, $post_types, $placeholders, $search_mode, $limit);
                $cut_attempts++;
            }

            if (count($post_ids) < floor($limit / 2) && str_word_count($term) >= 3) {
                $bi_terms = init_plugin_suite_live_search_generate_bigrams($term);
                foreach ($bi_terms as $bi_term) {
                    $like_bi = '%' . $wpdb->esc_like($bi_term) . '%';
                    $more_ids = init_plugin_suite_live_search_get_post_ids_by_mode($wpdb, $bi_term, $like_bi, $post_types, $placeholders, $search_mode, $limit);
                    $post_ids = array_merge($post_ids, $more_ids);
                }
                $post_ids = array_unique($post_ids);
                $post_ids = array_slice($post_ids, 0, $limit);
            }
        }

        $post_ids = apply_filters('init_plugin_suite_live_search_post_ids', $post_ids, $term, $request);

        wp_cache_set($cache_key, $post_ids, 'init_plugin_suite_live_search', 300);
    }

    $results = [];

    if (!empty($post_ids)) {
        $default_thumb = plugin_dir_url(dirname(__FILE__)) . 'assets/img/thumbnail.svg';
        $keywords = [$term];

        if (str_word_count($term) >= 3) {
            $keywords = array_merge($keywords, init_plugin_suite_live_search_generate_bigrams($term));
        }

        foreach ($post_ids as $post_id) {
            $thumb_id = get_post_thumbnail_id($post_id);
            $thumb_url = $thumb_id ? wp_get_attachment_image_url($thumb_id, 'thumbnail') : $default_thumb;

            $post_type_slug = get_post_type($post_id);
            $post_type_obj = get_post_type_object($post_type_slug);
            $post_type_name = $post_type_obj ? $post_type_obj->labels->singular_name : $post_type_slug;

            $category = get_the_category($post_id);
            $category_name = ($category && !is_wp_error($category)) ? $category[0]->name : '';

            $item = [
                'title'    => init_plugin_suite_live_search_highlight_keyword(esc_html(get_the_title($post_id)), $keywords),
                'url'      => get_permalink($post_id),
                'type'     => $post_type_name,
                'thumb'    => $thumb_url,
                'date'     => get_the_date('d/m/Y', $post_id),
                'category' => apply_filters('init_plugin_suite_live_search_category', $category_name, $post_id),
            ];

            $item = apply_filters('init_plugin_suite_live_search_result_item', $item, $post_id, $term, $request);

            $results[] = $item;
        }
    }

    $results = apply_filters('init_plugin_suite_live_search_results', $results, $post_ids, $term, $request);

    return rest_ensure_response($results);
}

function init_plugin_suite_live_search_get_post_ids_by_mode($wpdb, $term, $like, $post_types, $placeholders, $search_mode, $limit) {
    switch ($search_mode) {
        case 'title':
            return $wpdb->get_col($wpdb->prepare(
                "
                SELECT ID FROM {$wpdb->posts}
                WHERE post_status = 'publish'
                AND post_type IN ($placeholders)
                AND post_title LIKE %s
                ORDER BY LOCATE(%s, post_title), post_date DESC
                LIMIT %d
                ",
                ...array_merge($post_types, [$like, $term, $limit])
            ));

        case 'title_excerpt':
            return $wpdb->get_col($wpdb->prepare(
                "
                SELECT ID FROM {$wpdb->posts}
                WHERE post_status = 'publish'
                AND post_type IN ($placeholders)
                AND (post_title LIKE %s OR post_excerpt LIKE %s)
                ORDER BY LOCATE(%s, post_title), post_date DESC
                LIMIT %d
                ",
                ...array_merge($post_types, [$like, $like, $term, $limit])
            ));

        case 'title_content':
        default:
            return $wpdb->get_col($wpdb->prepare(
                "
                SELECT ID FROM {$wpdb->posts}
                WHERE post_status = 'publish'
                AND post_type IN ($placeholders)
                AND (post_title LIKE %s OR post_excerpt LIKE %s OR post_content LIKE %s)
                ORDER BY LOCATE(%s, post_title), post_date DESC
                LIMIT %d
                ",
                ...array_merge($post_types, [$like, $like, $like, $term, $limit])
            ));
    }
}

function init_plugin_suite_live_search_generate_bigrams($term) {
    $words = preg_split('/\s+/', $term);
    $bigrams = [];
    for ($i = 0; $i < count($words) - 1; $i++) {
        $bigrams[] = $words[$i] . ' ' . $words[$i + 1];
    }
    return $bigrams;
}

function init_plugin_suite_live_search_highlight_keyword($text, $keywords) {
    if (empty($text) || empty($keywords)) return $text;

    $remove_accents = function($str) {
        static $patterns = null, $replacements = null;
        if (!$patterns) {
            $patterns = [
                '/[áàảãạăắằẳẵặâấầẩẫậ]/u', '/[ÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ]/u',
                '/[éèẻẽẹêếềểễệ]/u', '/[ÉÈẺẼẸÊẾỀỂỄỆ]/u',
                '/[íìỉĩị]/u', '/[ÍÌỈĨỊ]/u',
                '/[óòỏõọôốồổỗộơớờởỡợ]/u', '/[ÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢ]/u',
                '/[úùủũụưứừửữự]/u', '/[ÚÙỦŨỤƯỨỪỬỮỰ]/u',
                '/[ýỳỷỹỵ]/u', '/[ÝỲỶỸỴ]/u',
                '/[đ]/u', '/[Đ]/u'
            ];
            $replacements = [
                'a','A','e','E','i','I','o','O','u','U','y','Y','d','D'
            ];
        }
        return preg_replace($patterns, $replacements, $str);
    };

    $original_text = $text;
    $text_no_diacritics = $remove_accents(mb_strtolower($text));
    if (is_string($keywords)) {
        $keywords = [$keywords];
    }

    $highlights = [];

    foreach ($keywords as $keyword) {
        $keyword_no_diacritics = $remove_accents(mb_strtolower($keyword));
        if (empty($keyword_no_diacritics)) continue;

        $len = mb_strlen($keyword_no_diacritics);
        $offset = 0;

        while (true) {
            $pos = mb_stripos($text_no_diacritics, $keyword_no_diacritics, $offset);
            if ($pos === false) break;

            $overlap = false;
            foreach ($highlights as $h) {
                if (!($pos + $len <= $h['start'] || $pos >= $h['end'])) {
                    $overlap = true;
                    break;
                }
            }
            if (!$overlap) {
                $highlights[] = ['start' => $pos, 'end' => $pos + $len];
            }
            $offset = $pos + $len;
        }
    }

    if (empty($highlights)) return $text;

    usort($highlights, function($a, $b) {
        return $a['start'] <=> $b['start'];
    });

    $result = '';
    $last_pos = 0;
    foreach ($highlights as $hl) {
        $result .= mb_substr($original_text, $last_pos, $hl['start'] - $last_pos);
        $result .= '<mark>' . mb_substr($original_text, $hl['start'], $hl['end'] - $hl['start']) . '</mark>';
        $last_pos = $hl['end'];
    }
    $result .= mb_substr($original_text, $last_pos);

    return $result;
}
