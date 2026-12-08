import type { RefObject } from "react";
import {
  Building2,
  Compass,
  Download,
  Heart,
  Home,
  ImageDown,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Printer,
  Search,
  Settings,
  Smartphone,
  Star,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui";
import routeIcon from "@/assets/figma/brand-route.svg";

type WebsiteQrPosterProps = {
  websiteUrl: string;
  qrContainerRef: RefObject<HTMLDivElement | null>;
  copied: boolean;
  onDownloadSvg: () => void;
  onDownloadPng: () => void;
  onCopyUrl: () => void;
  onPrintPoster: () => void;
};

function RevaEmblem() {
  return (
    <svg
      aria-hidden="true"
      className="qr-poster-reva-mark"
      viewBox="0 0 64 64"
      fill="none"
    >
      <g stroke="#F58220" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 6L58 32L32 58L6 32Z" />
        <path d="M19 19L45 45" />
        <path d="M45 19L19 45" />
        <path d="M25.5 12.5L51.5 38.5" />
        <path d="M12.5 25.5L38.5 51.5" />
        <path d="M38.5 12.5L12.5 38.5" />
        <path d="M51.5 25.5L25.5 51.5" />
      </g>
    </svg>
  );
}

function PhoneMockup() {
  return (
    <div aria-label="Mobile phone preview of Campus Facility Finder" className="qr-phone-stage">
      <div className="qr-phone-glow" aria-hidden="true" />
      <div className="qr-phone-device">
        <div className="qr-phone-button-left-top" aria-hidden="true" />
        <div className="qr-phone-button-left-mid" aria-hidden="true" />
        <div className="qr-phone-button-right" aria-hidden="true" />
        <div className="qr-phone-screen">
          <div className="qr-phone-statusbar">
            <span>9:41</span>
            <div className="qr-phone-island" aria-hidden="true">
              <span className="qr-phone-camera" />
            </div>
            <span className="qr-phone-signals" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>

          <div className="qr-phone-appbar">
            <div className="qr-phone-app-brand">
              <span className="qr-phone-app-logo">
                <img alt="" src={routeIcon} />
              </span>
              <div>
                <strong>Campus Facility Finder</strong>
                <small>REVA UNIVERSITY</small>
              </div>
            </div>
            <span className="qr-phone-role-pill">Mobile</span>
          </div>

          <div className="qr-phone-hero">
            <p className="qr-phone-hero-eyebrow">Smart Campus Portal</p>
            <h3>Find Anything on Campus</h3>
            <div className="qr-phone-search">
              <Search size={12} aria-hidden="true" />
              <span>Search buildings, labs, library…</span>
            </div>
          </div>

          <div className="qr-phone-body">
            <div className="qr-phone-section-head">
              <strong>Campus overview</strong>
              <span>Live</span>
            </div>

            <div className="qr-phone-metrics">
              <div className="qr-phone-metric">
                <small>Buildings</small>
                <strong>6</strong>
              </div>
              <div className="qr-phone-metric">
                <small>Floors</small>
                <strong>10</strong>
              </div>
              <div className="qr-phone-metric">
                <small>Facilities</small>
                <strong>13</strong>
              </div>
              <div className="qr-phone-metric accent">
                <small>Active Map</small>
                <strong>24/7</strong>
              </div>
            </div>

            <div className="qr-phone-map-card">
              <div className="qr-phone-map-visual" aria-hidden="true">
                <div className="qr-phone-map-road road-a" />
                <div className="qr-phone-map-road road-b" />
                <div className="qr-phone-map-block block-a" />
                <div className="qr-phone-map-block block-b" />
                <div className="qr-phone-map-pin">
                  <MapPin size={12} />
                </div>
              </div>
              <div className="qr-phone-map-copy">
                <strong>Interactive Campus Map</strong>
                <span>Turn-by-turn walking routes</span>
                <span className="qr-phone-cta-pill">Open map</span>
              </div>
            </div>
          </div>

          <div className="qr-phone-tabbar" aria-hidden="true">
            <span className="active">
              <Home size={12} />
              <small>Home</small>
            </span>
            <span>
              <MapIcon size={12} />
              <small>Map</small>
            </span>
            <span>
              <Compass size={12} />
              <small>Explore</small>
            </span>
            <span>
              <Heart size={12} />
              <small>Saved</small>
            </span>
          </div>
          <div className="qr-phone-home-indicator" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export function WebsiteQrPoster({
  websiteUrl,
  qrContainerRef,
  copied,
  onDownloadSvg,
  onDownloadPng,
  onCopyUrl,
  onPrintPoster,
}: WebsiteQrPosterProps) {
  return (
    <div className="qr-poster-stack">
      <div className="qr-poster-toolbar no-print">
        <div className="qr-poster-url-meta">
          <span className="eyebrow">OFFICIAL WEBSITE LINK</span>
          <a className="text-link website-qr-url" href={websiteUrl} rel="noreferrer" target="_blank">
            {websiteUrl}
          </a>
        </div>
        <div className="admin-choice-actions">
          <Button icon={<Download size={16} />} onClick={onDownloadSvg}>
            Download QR (SVG)
          </Button>
          <Button icon={<ImageDown size={16} />} variant="secondary" onClick={onDownloadPng}>
            Download poster (PNG)
          </Button>
          <Button variant="secondary" onClick={onCopyUrl}>
            {copied ? "Copied link" : "Copy website link"}
          </Button>
          <Button icon={<Printer size={16} />} variant="secondary" onClick={onPrintPoster}>
            Print poster
          </Button>
        </div>
      </div>

      <article aria-label="REVA University Campus Facility Finder QR poster" className="qr-poster">
        <div className="qr-poster-corner-top" aria-hidden="true" />
        <div className="qr-poster-dots" aria-hidden="true" />
        <svg aria-hidden="true" className="qr-poster-campus-bg" viewBox="0 0 420 260" fill="none">
          <path
            d="M40 245V120L150 96V245M150 245V62L285 38V245M285 245V82L395 66V245"
            stroke="#9BB8DC"
            strokeWidth="2"
            opacity="0.34"
          />
          <g fill="#B6CEE9" opacity="0.24">
            <rect x="172" y="82" width="18" height="22" rx="2" />
            <rect x="202" y="77" width="18" height="22" rx="2" />
            <rect x="232" y="72" width="18" height="22" rx="2" />
            <rect x="172" y="118" width="18" height="22" rx="2" />
            <rect x="202" y="113" width="18" height="22" rx="2" />
            <rect x="232" y="108" width="18" height="22" rx="2" />
            <rect x="305" y="100" width="18" height="22" rx="2" />
            <rect x="335" y="96" width="18" height="22" rx="2" />
            <rect x="365" y="92" width="18" height="22" rx="2" />
          </g>
        </svg>

        <header className="qr-poster-header">
          <div className="qr-poster-reva">
            <RevaEmblem />
            <div className="qr-poster-reva-divider" aria-hidden="true" />
            <div className="qr-poster-reva-text">
              <strong className="qr-poster-reva-name">REVA</strong>
              <span className="qr-poster-reva-sub">UNIVERSITY</span>
              <small>Bengaluru, India</small>
            </div>
          </div>

          <div className="qr-poster-tagline-wrap">
            <div className="qr-poster-tagline-group">
              <p className="qr-poster-tagline">Find &bull; Explore &bull; Access</p>
              <svg aria-hidden="true" className="qr-poster-underline" viewBox="0 0 230 16" fill="none">
                <path
                  d="M4 12C68 3 158 2 226 10"
                  stroke="#F58220"
                  strokeLinecap="round"
                  strokeWidth="3.5"
                />
              </svg>
            </div>
            <span className="qr-poster-header-pin" aria-hidden="true">
              <MapPin size={22} />
            </span>
          </div>
        </header>

        <div className="qr-poster-title-block">
          <h1>
            <span className="navy">Campus</span> <span className="orange">Facility</span>{" "}
            <span className="navy">Finder</span>
          </h1>
          <div className="qr-poster-subtitle-row">
            <span className="qr-poster-rule" aria-hidden="true" />
            <p>Your Campus. Just a Scan Away!</p>
            <span className="qr-poster-rule" aria-hidden="true" />
          </div>
        </div>

        <div className="qr-poster-main">
          <PhoneMockup />

          <div className="qr-poster-arrow" aria-hidden="true">
            <svg viewBox="0 0 110 56" fill="none">
              <path
                d="M8 42C34 22 66 20 96 31"
                stroke="#0B2D52"
                strokeLinecap="round"
                strokeWidth="4.2"
              />
              <path
                d="M84 19L99 32L81 39"
                stroke="#0B2D52"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="4.2"
              />
            </svg>
          </div>

          <div className="qr-poster-scan-col">
            <div className="qr-scan-me-badge">
              <Smartphone size={18} aria-hidden="true" />
              <span>Scan Me</span>
              <svg aria-hidden="true" className="qr-scan-sparks" viewBox="0 0 28 28" fill="none">
                <path d="M5 12L15 4" stroke="#F58220" strokeLinecap="round" strokeWidth="3" />
                <path d="M11 18L24 14" stroke="#F58220" strokeLinecap="round" strokeWidth="3" />
                <path d="M10 24L21 25" stroke="#F58220" strokeLinecap="round" strokeWidth="3" />
              </svg>
            </div>

            <div className="qr-poster-frame">
              <span aria-hidden="true" className="qr-bracket tl" />
              <span aria-hidden="true" className="qr-bracket tr" />
              <span aria-hidden="true" className="qr-bracket bl" />
              <span aria-hidden="true" className="qr-bracket br" />
              <div className="qr-svg-holder" ref={qrContainerRef}>
                <QRCodeSVG
                  bgColor="#FFFFFF"
                  fgColor="#0B2D52"
                  includeMargin={false}
                  level="M"
                  size={208}
                  title="REVA University Campus Facility Finder QR code"
                  value={websiteUrl}
                />
              </div>
            </div>
          </div>
        </div>

        <footer className="qr-poster-footer">
          <div className="qr-poster-features">
            <div className="qr-poster-feature">
              <span className="qr-poster-feature-icon" aria-hidden="true">
                <Building2 size={24} />
              </span>
              <p>
                Explore
                <br />
                Buildings &amp; Floors
              </p>
            </div>

            <div className="qr-poster-feature">
              <span className="qr-poster-feature-icon" aria-hidden="true">
                <MapPin size={24} />
              </span>
              <p>
                Find Facilities
                <br />
                on Map
              </p>
            </div>

            <div className="qr-poster-feature">
              <span className="qr-poster-feature-icon feedback" aria-hidden="true">
                <MessageSquare size={24} />
                <Star className="qr-poster-feature-star" size={12} fill="#F58220" stroke="#F58220" />
              </span>
              <p>Share Feedback</p>
            </div>

            <div className="qr-poster-feature">
              <span className="qr-poster-feature-icon" aria-hidden="true">
                <Settings size={24} />
              </span>
              <p>
                Manage Campus
                <br />
                with Ease
              </p>
            </div>
          </div>

          <div className="qr-poster-corner-bottom">
            <span>Smart Campus.</span>
            <strong>Better Experience.</strong>
          </div>
        </footer>
      </article>
    </div>
  );
}
