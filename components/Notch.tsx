"use client";
import { useEffect, useRef, useState } from "react";
import { animate } from "animejs";
import gsap from "gsap";
import {
  LuCloudRain,
  LuFolderOpen,
  LuHouse,
  LuMail,
  LuMoon,
  LuMusic,
  LuPause,
  LuPlay,
  LuPower,
  LuUser,
  LuVolume2,
  LuX,
} from "react-icons/lu";
import { FaGithub } from "react-icons/fa6";
import { whenBooted } from "@/lib/boot";

const MOBILE = "(max-width: 640px)";

export default function Notch() {
  const audio = useRef<HTMLAudioElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [cc, setCc] = useState(false);
  const [rain, setRain] = useState(true);
  const [progress, setProgress] = useState(0);
  const [clock, setClock] = useState({ date: "", time: "" });
  const [vol, setVol] = useState(0.5);
  const volRef = useRef(0.5);

  const toggle = async () => {
    const a = audio.current!;
    if (a.paused) {
      try {
        await a.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      a.pause();
      setPlaying(false);
    }
  };

  useEffect(() => {
    const fmt = () => ({
      date: new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
      time: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
    });
    setClock(fmt());
    const t = setInterval(() => setClock(fmt()), 20000);
    return () => clearInterval(t);
  }, []);

  useEffect(
    () =>
      whenBooted(() => {
        animate(".notch", { translateY: [-40, 0], duration: 900, delay: 300, ease: "outExpo" });
      }, true),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setExpanded(false);
        setCc(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!cc) return;
    closeRef.current?.focus();
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [cc]);

  useEffect(() => {
    volRef.current = vol;
    if (audio.current) audio.current.volume = vol;
  }, [vol]);

  useEffect(() => {
    const onOff = () => {
      const a = audio.current;
      setOpen(false);
      setCc(false);
      if (!a) return;
      gsap.to(a, {
        volume: 0,
        duration: 0.8,
        onComplete: () => {
          a.pause();
          a.currentTime = 0;
          a.volume = volRef.current;
          setPlaying(false);
        },
      });
    };
    window.addEventListener("boot-poweroff", onOff);
    return () => window.removeEventListener("boot-poweroff", onOff);
  }, []);

  useEffect(() => {
    // fired from the power-on click, so the browser allows sound
    const onPower = () => {
      const a = audio.current;
      if (a) a.play().then(() => setPlaying(true)).catch(() => {});
    };
    window.addEventListener("boot-power", onPower);
    return () => window.removeEventListener("boot-power", onPower);
  }, []);

  useEffect(() => {
    const onToggle = () => {
      setExpanded(true);
      setOpen(true);
      toggle();
    };
    window.addEventListener("toggle-music", onToggle);
    return () => window.removeEventListener("toggle-music", onToggle);
  }, []);

  const onTime = () => {
    const a = audio.current!;
    setProgress(a.duration ? (a.currentTime / a.duration) * 100 : 0);
  };

  const toggleRain = () => {
    setRain((v) => !v);
    window.dispatchEvent(new Event("toggle-rain"));
  };

  return (
    <div className="notch-wrap">
      <header
        className={`notch ${expanded ? "expanded" : ""} ${open ? "open" : ""} ${playing ? "playing" : ""}`}
        onPointerEnter={(e) => e.pointerType === "mouse" && setExpanded(true)}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          if (e.currentTarget.contains(document.activeElement)) return;
          setExpanded(false);
          setOpen(false);
        }}
        onFocus={() => setExpanded(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setExpanded(false);
            setOpen(false);
          }
        }}
      >
        <audio ref={audio} src="/music/snowman.mp3" loop preload="none" onTimeUpdate={onTime} />

        <button
          className="notch-mini"
          onClick={() => {
            if (window.matchMedia(MOBILE).matches) {
              setCc(true);
              setExpanded(false);
              setOpen(false);
              return;
            }
            setExpanded(true);
            setOpen(true);
          }}
          tabIndex={expanded ? -1 : 0}
          aria-label="Open controls"
          aria-haspopup="dialog"
          aria-expanded={cc}
          aria-hidden={expanded}
        >
          <span className="notch-mini-brand">
            <LuMoon aria-hidden="true" />
            <span>Andro</span>
          </span>
          <span className="notch-mini-end">
            <span className={`notch-mini-time ${clock.time ? "" : "is-empty"}`}>{clock.time || "0:00"}</span>
            <span className="eq" aria-hidden="true"><i /><i /><i /></span>
            <svg className="notch-mini-chev" width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M2 4l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </span>
        </button>

        <div className="notch-bar">
          <a className="notch-brand" href="#" data-go="0">
            <LuMoon aria-hidden="true" />
            <span>Andro</span>
          </a>

          <nav className="notch-nav" aria-label="Sections">
            <a href="#" data-go="1">About</a>
            <a href="#" data-go="2">Work</a>
            <a href="#" data-go="3">Contact</a>
          </nav>

          <div className="notch-status">
            <span className="notch-where">Ghaziabad</span>
            <span className={`notch-date ${clock.date ? "" : "is-empty"}`}>{clock.date || "Mon, 1 Jan"}</span>
            <span className={`notch-time ${clock.time ? "" : "is-empty"}`}>{clock.time || "0:00"}</span>

            <button
              className="notch-music"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label="Now playing: Snowman by Sia"
            >
              <span className="eq" aria-hidden="true"><i /><i /><i /></span>
              <span className="notch-music-label">snowman</span>
            </button>

            <button
              className="pwr-btn"
              onClick={() => window.dispatchEvent(new Event("shutdown"))}
              aria-label="Shut down"
              title="Shut down"
            >
              <LuPower />
            </button>
          </div>
        </div>

        <div className="notch-player">
          <div className="notch-player-inner">
            <button className="notch-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <LuPause /> : <LuPlay />}
            </button>
            <div className="notch-meta">
              <b>Snowman</b><small>Sia</small>
              <div className="bar"><i style={{ width: `${progress}%` }} /></div>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={vol}
              onChange={(e) => setVol(+e.target.value)}
              aria-label="Volume"
            />
          </div>
        </div>
      </header>

      {cc && (
        <div className="cc">
          <button className="cc-scrim" onClick={() => setCc(false)} aria-label="Close control centre" tabIndex={-1} />
          <div className="cc-panel" role="dialog" aria-modal="true" aria-labelledby="cc-title">
            <div className="cc-head">
              <h2 id="cc-title">Control centre</h2>
              <button ref={closeRef} className="cc-close" onClick={() => setCc(false)} aria-label="Close control centre">
                <LuX />
              </button>
            </div>

            <div className="cc-player">
              <span className="cc-art" aria-hidden="true"><LuMusic /></span>
              <div className="cc-meta">
                <b>Snowman</b>
                <span>Sia · {playing ? "playing" : "paused"}</span>
              </div>
              <button className="cc-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
                {playing ? <LuPause /> : <LuPlay />}
              </button>
            </div>

            <div className="cc-progress" aria-hidden="true"><i style={{ width: `${progress}%` }} /></div>

            <div className="cc-vol">
              <LuVolume2 aria-hidden="true" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={vol}
                onChange={(e) => setVol(+e.target.value)}
                aria-label="Volume"
              />
              <span>{Math.round(vol * 100)}</span>
            </div>

            <div className="cc-grid">
              <a className="cc-tile" href="mailto:rishabhmadhwaldev@gmail.com">
                <LuMail aria-hidden="true" />
                <span>Email</span>
              </a>
              <a className="cc-tile" href="https://github.com/androdotdev" target="_blank" rel="noreferrer">
                <FaGithub aria-hidden="true" />
                <span>GitHub</span>
              </a>
              <button className={`cc-tile ${rain ? "on" : ""}`} onClick={toggleRain} aria-pressed={rain}>
                <LuCloudRain aria-hidden="true" />
                <span>Rain {rain ? "on" : "off"}</span>
              </button>
            </div>

            <nav className="cc-apps" aria-label="Apps">
              <a href="#" data-go="0" onClick={() => setCc(false)}>
                <LuHouse aria-hidden="true" /><span>Home</span>
              </a>
              <a href="#" data-go="1" onClick={() => setCc(false)}>
                <LuUser aria-hidden="true" /><span>About</span>
              </a>
              <a href="#" data-go="2" onClick={() => setCc(false)}>
                <LuFolderOpen aria-hidden="true" /><span>Work</span>
              </a>
              <a href="#" data-go="3" onClick={() => setCc(false)}>
                <LuMail aria-hidden="true" /><span>Contact</span>
              </a>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
