<?php
/**
 * Plugin Name: Rakkor - Carrousel
 * Plugin URI: https://lynxhub.cloud
 * Description: Extension modulaire pour Rakkor ajoutant le widget Bannière / Carrousel automatique : effets indépendants (Classique, Diagonale, CrashZoom, Fondu enchaîné), texte superposé multi-lignes personnalisable, recadrage d'image (focal X/Y + zoom), hauteurs responsive et swipe tactile.
 * Version: 1.2.2
 * Requires at least: 6.2
 * Requires PHP: 8.0
 * Requires Plugins: rakkor
 * Author: Lynxhub
 * Author URI: https://lynxhub.cloud
 * License: GPL v2 or later
 * Text Domain: rakkor-carrousel
 *
 * @package Rakkor_Carrousel
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'RAKKOR_CARROUSEL_VERSION', '1.2.2' );
define( 'RAKKOR_CARROUSEL_URL', plugin_dir_url( __FILE__ ) );

class Rakkor_Carrousel_Addon {

	const WIDGET_TYPE = 'carousel';

	const EFFECTS_MAP = array(
		'classic-left'   => 'classic',
		'classic-right'  => 'classic',
		'classic-up'     => 'classic',
		'classic-down'   => 'classic',
		'diagonal-tl-br' => 'diagonal',
		'diagonal-br-tl' => 'diagonal',
		'crashzoom-in'   => 'crashzoom',
		'crashzoom-out'  => 'crashzoom',
	);

	const ALLOWED_POSITIONS = array(
		'top-left',
		'top-center',
		'top-right',
		'center-left',
		'center',
		'center-right',
		'bottom-left',
		'bottom-center',
		'bottom-right',
	);

	/**
	 * Hook into Rakkor Core once loaded.
	 */
	public static function init() {
		add_action( 'rakkor_loaded', array( __CLASS__, 'register_with_rakkor' ) );
		add_action( 'admin_notices', array( __CLASS__, 'maybe_show_dependency_notice' ) );
	}

	/**
	 * Show friendly admin notice if Rakkor core is inactive.
	 */
	public static function maybe_show_dependency_notice() {
		if ( defined( 'RAKKOR_VERSION' ) || ! current_user_can( 'activate_plugins' ) ) {
			return;
		}
		echo '<div class="notice notice-warning"><p><strong>Rakkor - Carrousel</strong> nécessite l’extension principale <strong>Rakkor (v2.0+)</strong> pour fonctionner.</p></div>';
	}

	/**
	 * Register widget hooks on Rakkor Core.
	 */
	public static function register_with_rakkor() {
		add_filter( 'rakkor_allowed_widgets', array( __CLASS__, 'add_widget_type' ) );
		add_filter( 'rakkor_sanitize_widget_content', array( __CLASS__, 'sanitize_widget_content' ), 10, 3 );
		add_filter( 'rakkor_render_widget', array( __CLASS__, 'render_widget' ), 10, 3 );
		add_action( 'rakkor_enqueue_layout_assets', array( __CLASS__, 'enqueue_for_layout' ) );
		add_action( 'rakkor_enqueue_editor_assets', array( __CLASS__, 'enqueue_editor_assets' ) );
	}

	public static function add_widget_type( array $widgets ) {
		if ( ! in_array( self::WIDGET_TYPE, $widgets, true ) ) {
			$widgets[] = self::WIDGET_TYPE;
		}
		return $widgets;
	}

	public static function get_default_slide() {
		return array(
			'url'             => '',
			'attachmentId'    => 0,
			'alt'             => '',
			'link'            => '',
			'target'          => '_self',
			'cropX'           => 50,
			'cropY'           => 50,
			'cropScale'       => 1.0,
			'overlayText'     => '',
			'overlayFontSize' => '28px',
			'overlayWeight'   => '700',
			'overlayItalic'   => false,
			'overlayColor'    => '#FFFFFF',
			'overlayBg'       => 'rgba(15, 10, 32, 0.55)',
			'overlayPosition' => 'bottom-left',
			'overlayAlign'    => 'left',
		);
	}

	public static function sanitize_widget_content( $content, $type, $raw ) {
		if ( self::WIDGET_TYPE !== $type ) {
			return $content;
		}
		return self::sanitize_content( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Strict HTML whitelist for RichText overlay captions.
	 *
	 * @return array
	 */
	public static function get_allowed_overlay_html() {
		return array(
			'p'      => array( 'style' => true ),
			'div'    => array( 'style' => true ),
			'br'     => array(),
			'h1'     => array( 'style' => true ),
			'h2'     => array( 'style' => true ),
			'h3'     => array( 'style' => true ),
			'h4'     => array( 'style' => true ),
			'h5'     => array( 'style' => true ),
			'h6'     => array( 'style' => true ),
			'strong' => array( 'style' => true ),
			'b'      => array( 'style' => true ),
			'em'     => array( 'style' => true ),
			'i'      => array( 'style' => true ),
			'u'      => array( 'style' => true ),
			's'      => array( 'style' => true ),
			'span'   => array( 'style' => true ),
			'font'   => array( 'color' => true, 'size' => true, 'style' => true ),
			'ul'         => array( 'style' => true ),
			'ol'         => array( 'style' => true ),
			'li'         => array( 'style' => true ),
			'blockquote' => array( 'style' => true ),
			'hr'         => array( 'style' => true ),
			'a'          => array(
				'href'   => true,
				'target' => true,
				'rel'    => true,
				'style'  => true,
			),
		);
	}

	/**
	 * Sanitize RichText overlay HTML safely.
	 *
	 * @param mixed $raw Raw HTML/text.
	 * @return string
	 */
	public static function sanitize_overlay_html( $raw ) {
		$str = (string) $raw;
		if ( '' === trim( $str ) ) {
			return '';
		}
		if ( function_exists( 'wp_kses' ) ) {
			return trim( wp_kses( $str, self::get_allowed_overlay_html() ) );
		}
		return trim( strip_tags( $str, '<p><div><br><h1><h2><h3><h4><h5><h6><strong><b><em><i><u><s><span><font><ul><ol><li><a>' ) );
	}

	public static function sanitize_content( array $raw ) {
		$slides = array();
		if ( ! empty( $raw['slides'] ) && is_array( $raw['slides'] ) ) {
			foreach ( $raw['slides'] as $slide ) {
				if ( ! is_array( $slide ) ) {
					continue;
				}
				$target  = isset( $slide['target'] ) && in_array( $slide['target'], array( '_self', '_blank' ), true ) ? $slide['target'] : '_self';
				$pos     = isset( $slide['overlayPosition'] ) && in_array( $slide['overlayPosition'], self::ALLOWED_POSITIONS, true ) ? $slide['overlayPosition'] : 'bottom-left';
				$align   = isset( $slide['overlayAlign'] ) && in_array( $slide['overlayAlign'], array( 'left', 'center', 'right' ), true ) ? $slide['overlayAlign'] : 'left';
				$weight  = isset( $slide['overlayWeight'] ) && in_array( (string) $slide['overlayWeight'], array( '400', '500', '600', '700', '800' ), true ) ? (string) $slide['overlayWeight'] : '700';
				$crop_x  = isset( $slide['cropX'] ) ? max( 0, min( 100, (int) $slide['cropX'] ) ) : 50;
				$crop_y  = isset( $slide['cropY'] ) ? max( 0, min( 100, (int) $slide['cropY'] ) ) : 50;
				$scale   = isset( $slide['cropScale'] ) && is_numeric( $slide['cropScale'] ) ? max( 1.0, min( 2.0, (float) $slide['cropScale'] ) ) : 1.0;

				$slides[] = array(
					'url'             => esc_url_raw( $slide['url'] ?? '' ),
					'attachmentId'    => isset( $slide['attachmentId'] ) ? absint( $slide['attachmentId'] ) : 0,
					'alt'             => sanitize_text_field( $slide['alt'] ?? '' ),
					'link'            => esc_url_raw( $slide['link'] ?? '' ),
					'target'          => $target,
					'cropX'           => $crop_x,
					'cropY'           => $crop_y,
					'cropScale'       => round( $scale, 2 ),
					'overlayText'     => self::sanitize_overlay_html( $slide['overlayText'] ?? '' ),
					'overlayFontSize' => class_exists( 'Rakkor_Sanitizer' ) ? Rakkor_Sanitizer::sanitize_css_length( $slide['overlayFontSize'] ?? '24px', '24px' ) : '24px',
					'overlayWeight'   => $weight,
					'overlayItalic'   => ! empty( $slide['overlayItalic'] ),
					'overlayColor'    => class_exists( 'Rakkor_Sanitizer' ) ? Rakkor_Sanitizer::sanitize_css_color( $slide['overlayColor'] ?? '#FFFFFF', '#FFFFFF' ) : '#FFFFFF',
					'overlayBg'       => class_exists( 'Rakkor_Sanitizer' ) ? Rakkor_Sanitizer::sanitize_css_color( $slide['overlayBg'] ?? 'rgba(15, 10, 32, 0.55)', 'rgba(15, 10, 32, 0.55)' ) : 'rgba(15, 10, 32, 0.55)',
					'overlayPosition' => $pos,
					'overlayAlign'    => $align,
				);
			}
		}

		// Minimum 3 slides, no upper limit.
		while ( count( $slides ) < 3 ) {
			$slides[] = self::get_default_slide();
		}

		$effect        = isset( $raw['effect'] ) && isset( self::EFFECTS_MAP[ $raw['effect'] ] ) ? $raw['effect'] : 'classic-left';
		$delay         = max( 1, min( 60, isset( $raw['delay'] ) ? (int) $raw['delay'] : 5 ) );
		$speed         = max( 150, min( 3000, isset( $raw['speed'] ) ? (int) $raw['speed'] : 650 ) );
		$fade_enabled  = ! empty( $raw['fadeEnabled'] );
		$fade_duration = max( 100, min( 3000, isset( $raw['fadeDuration'] ) ? (int) $raw['fadeDuration'] : 500 ) );

		return array(
			'slides'        => $slides,
			'heightDesktop' => self::sanitize_height( $raw['heightDesktop'] ?? '460px', '460px' ),
			'heightTablet'  => self::sanitize_height( $raw['heightTablet'] ?? '360px', '360px' ),
			'heightMobile'  => self::sanitize_height( $raw['heightMobile'] ?? '260px', '260px' ),
			'delay'         => $delay,
			'speed'         => $speed,
			'effect'        => $effect,
			'fadeEnabled'   => $fade_enabled,
			'fadeDuration'  => $fade_duration,
		);
	}

	private static function sanitize_height( $val, $fallback ) {
		$val = trim( (string) $val );
		return preg_match( '/^\d+(\.\d+)?(px|vh|%)$/', $val ) ? $val : $fallback;
	}

	public static function enqueue_editor_assets() {
		if ( function_exists( 'wp_enqueue_editor' ) ) {
			wp_enqueue_editor();
		}

		wp_enqueue_style(
			'rakkor-carousel-core',
			RAKKOR_CARROUSEL_URL . 'assets/css/carousel-core.css',
			array( 'rakkor-editor' ),
			RAKKOR_CARROUSEL_VERSION
		);

		wp_enqueue_style(
			'rakkor-carrousel-editor-css',
			RAKKOR_CARROUSEL_URL . 'assets/css/editor-addon.css',
			array( 'rakkor-editor' ),
			RAKKOR_CARROUSEL_VERSION
		);

		wp_enqueue_script(
			'rakkor-carrousel-editor',
			RAKKOR_CARROUSEL_URL . 'assets/js/editor-addon.js',
			array( 'rakkor-editor', 'wp-editor' ),
			RAKKOR_CARROUSEL_VERSION,
			true
		);
	}

	public static function enqueue_assets_for_effect( $effect, $fade_enabled = false ) {
		if ( ! function_exists( 'wp_enqueue_style' ) ) {
			return;
		}

		wp_enqueue_style(
			'rakkor-carousel-core',
			RAKKOR_CARROUSEL_URL . 'assets/css/carousel-core.css',
			array( 'rakkor-frontend' ),
			RAKKOR_CARROUSEL_VERSION
		);

		wp_enqueue_script(
			'rakkor-carousel-core',
			RAKKOR_CARROUSEL_URL . 'assets/js/carousel-core.js',
			array(),
			RAKKOR_CARROUSEL_VERSION,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);

		$family = self::EFFECTS_MAP[ $effect ] ?? 'classic';
		self::enqueue_effect_module( $family );

		if ( $fade_enabled ) {
			self::enqueue_effect_module( 'fade' );
		}
	}

	private static function enqueue_effect_module( $family ) {
		$allowed = array( 'classic', 'diagonal', 'crashzoom', 'fade' );
		if ( ! in_array( $family, $allowed, true ) ) {
			return;
		}

		wp_enqueue_style(
			'rakkor-carousel-effect-' . $family,
			RAKKOR_CARROUSEL_URL . 'assets/css/effects/' . $family . '.css',
			array( 'rakkor-carousel-core' ),
			RAKKOR_CARROUSEL_VERSION
		);

		wp_enqueue_script(
			'rakkor-carousel-effect-' . $family,
			RAKKOR_CARROUSEL_URL . 'assets/js/effects/' . $family . '.js',
			array( 'rakkor-carousel-core' ),
			RAKKOR_CARROUSEL_VERSION,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);
	}

	public static function enqueue_for_layout( array $layout ) {
		if ( empty( $layout['sections'] ) || ! is_array( $layout['sections'] ) ) {
			return;
		}
		foreach ( $layout['sections'] as $section ) {
			foreach ( ( $section['columns'] ?? array() ) as $col ) {
				foreach ( ( $col['widgets'] ?? array() ) as $w ) {
					if ( isset( $w['type'] ) && self::WIDGET_TYPE === $w['type'] ) {
						$c = $w['content'] ?? array();
						self::enqueue_assets_for_effect(
							$c['effect'] ?? 'classic-left',
							! empty( $c['fadeEnabled'] )
						);
					}
				}
			}
		}
	}

	public static function render_widget( $html, $type, array $widget ) {
		if ( self::WIDGET_TYPE !== $type ) {
			return $html;
		}

		$c      = self::sanitize_content( $widget['content'] ?? array() );
		$slides = $c['slides'];

		self::enqueue_assets_for_effect( $c['effect'], $c['fadeEnabled'] );

		$css_vars = sprintf(
			'--rakkor-height-desktop:%s;--rakkor-height-tablet:%s;--rakkor-height-mobile:%s;--rakkor-height:%s;--rakkor-speed:%dms;--rakkor-fade-duration:%dms;',
			$c['heightDesktop'],
			$c['heightTablet'],
			$c['heightMobile'],
			$c['heightDesktop'],
			(int) $c['speed'],
			(int) $c['fadeDuration']
		);

		$classes = 'rk-carousel' . ( $c['fadeEnabled'] ? ' is-fade-enabled' : '' );

		$out  = '<div class="' . esc_attr( $classes ) . '"';
		$out .= ' data-rakkor-carousel="1"';
		$out .= ' data-effect="' . esc_attr( $c['effect'] ) . '"';
		$out .= ' data-delay="' . absint( $c['delay'] ) . '"';
		$out .= ' data-speed="' . absint( $c['speed'] ) . '"';
		$out .= ' data-fade="' . ( $c['fadeEnabled'] ? '1' : '0' ) . '"';
		$out .= ' data-fade-duration="' . absint( $c['fadeDuration'] ) . '"';
		$out .= ' style="' . esc_attr( $css_vars ) . '"';
		$out .= ' role="region" aria-roledescription="carousel" aria-label="' . esc_attr__( 'Carrousel de bannières', 'rakkor-carrousel' ) . '">';

		$out .= '<div class="rk-carousel__track">';
		foreach ( $slides as $index => $slide ) {
			$is_active = ( 0 === $index );
			$s_class   = 'rk-carousel__slide' . ( $is_active ? ' is-active' : '' );
			$out      .= '<div class="' . esc_attr( $s_class ) . '" data-slide-index="' . absint( $index ) . '" aria-hidden="' . ( $is_active ? 'false' : 'true' ) . '">';

			$has_link = ! empty( $slide['link'] );
			if ( $has_link ) {
				$rel  = ( '_blank' === $slide['target'] ) ? ' rel="noopener noreferrer"' : '';
				$out .= '<a class="rk-carousel__link" href="' . esc_url( $slide['link'] ) . '" target="' . esc_attr( $slide['target'] ) . '"' . $rel . '>';
			}

			if ( ! empty( $slide['url'] ) ) {
				$img_style = sprintf(
					'object-position:%d%% %d%%;transform-origin:%d%% %d%%;transform:scale(%s);',
					(int) $slide['cropX'],
					(int) $slide['cropY'],
					(int) $slide['cropX'],
					(int) $slide['cropY'],
					number_format( (float) $slide['cropScale'], 2, '.', '' )
				);
				$out .= sprintf(
					'<img class="rk-carousel__img" src="%s" alt="%s" style="%s" loading="%s" draggable="false" />',
					esc_url( $slide['url'] ),
					esc_attr( $slide['alt'] ),
					esc_attr( $img_style ),
					$is_active ? 'eager' : 'lazy'
				);
			} else {
				$out .= '<div class="rk-carousel__placeholder" aria-hidden="true"><span>' . sprintf( esc_html__( 'Diapositive %d', 'rakkor-carrousel' ), absint( $index + 1 ) ) . '</span></div>';
			}

			// Close slide link behind the RichText overlay so inner TinyMCE links are valid and clickable.
			if ( $has_link ) {
				$out .= '</a>';
			}

			// Optional RichText styled overlay above the image & slide link layer.
			$raw_overlay = trim( (string) $slide['overlayText'] );
			if ( '' !== $raw_overlay ) {
				$rendered_overlay = ( false !== strpos( $raw_overlay, '<' ) )
					? self::sanitize_overlay_html( $raw_overlay )
					: nl2br( esc_html( $raw_overlay ) );

				$ov_style = sprintf(
					'font-size:%s;font-weight:%s;font-style:%s;color:%s;background-color:%s;text-align:%s;',
					$slide['overlayFontSize'],
					$slide['overlayWeight'],
					$slide['overlayItalic'] ? 'italic' : 'normal',
					$slide['overlayColor'],
					$slide['overlayBg'],
					$slide['overlayAlign']
				);
				$out .= '<div class="rk-carousel__overlay rk-pos--' . esc_attr( $slide['overlayPosition'] ) . '">';
				$out .= '<div class="rk-carousel__caption" style="' . esc_attr( $ov_style ) . '">' . $rendered_overlay . '</div>';
				$out .= '</div>';
			}

			$out .= '</div>';
		}
		$out .= '</div>';

		$out .= '<button type="button" class="rk-carousel__nav rk-carousel__nav--prev" data-rk-prev aria-label="' . esc_attr__( 'Diapositive précédente', 'rakkor-carrousel' ) . '">';
		$out .= '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><polygon points="11,2 4,8 11,14" fill="currentColor"/></svg>';
		$out .= '</button>';

		$out .= '<button type="button" class="rk-carousel__nav rk-carousel__nav--next" data-rk-next aria-label="' . esc_attr__( 'Diapositive suivante', 'rakkor-carrousel' ) . '">';
		$out .= '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><polygon points="5,2 12,8 5,14" fill="currentColor"/></svg>';
		$out .= '</button>';

		$out .= '<div class="rk-carousel__dots" role="tablist" aria-label="' . esc_attr__( 'Pagination du carrousel', 'rakkor-carrousel' ) . '">';
		foreach ( $slides as $index => $slide ) {
			$is_active = ( 0 === $index );
			$out      .= sprintf(
				'<button type="button" class="rk-carousel__dot%s" data-rk-dot="%d" role="tab" aria-selected="%s" aria-label="%s"></button>',
				$is_active ? ' is-active' : '',
				absint( $index ),
				$is_active ? 'true' : 'false',
				esc_attr( sprintf( __( 'Aller à la diapositive %d', 'rakkor-carrousel' ), $index + 1 ) )
			);
		}
		$out .= '</div>';

		$out .= '</div>';
		return $out;
	}
}

Rakkor_Carrousel_Addon::init();
