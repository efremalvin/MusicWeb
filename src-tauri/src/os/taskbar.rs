//! Native Windows Taskbar Thumbnail Preview Toolbar (`Prev`, `Play/Pause`, `Next`)
//! using Win32 `ITaskbarList3::ThumbBarAddButtons` & `SetWindowSubclass`.

#[cfg(target_os = "windows")]
mod win_impl {
    use std::ffi::c_void;
    use std::sync::OnceLock;
    use tauri::{AppHandle, Emitter};
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        CreateBitmap, CreateDIBSection, DeleteObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
        DIB_RGB_COLORS, HBITMAP,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{
        DefSubclassProc, ITaskbarList3, SetWindowSubclass, TaskbarList, THBF_ENABLED,
        THBN_CLICKED, THB_ICON, THB_TOOLTIP, THUMBBUTTON,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateIconIndirect, DestroyIcon, HICON, ICONINFO, WM_COMMAND,
    };

    const BTN_PREV: u32 = 101;
    const BTN_TOGGLE: u32 = 102;
    const BTN_NEXT: u32 = 103;
    const SUBCLASS_ID: usize = 0x5658_5442; // "VXTB"

    static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

    #[derive(Clone, Copy)]
    enum Glyph {
        Prev,
        Play,
        Pause,
        Next,
    }

    fn create_glyph_icon(glyph: Glyph) -> Option<HICON> {
        const W: i32 = 16;
        const H: i32 = 16;
        let mut pixels = [0u32; (W * H) as usize]; // BGRA premultiplied
        let white: u32 = 0xFFFF_FFFF;

        let mut set_px = |x: i32, y: i32| {
            if (0..W).contains(&x) && (0..H).contains(&y) {
                pixels[(y * W + x) as usize] = white;
            }
        };

        match glyph {
            Glyph::Play => {
                for y in 2i32..=13 {
                    let dist = (y - 7).abs().min((y - 8).abs());
                    let span = (6 - dist).max(0) * 2;
                    for x in 4..(4 + span).min(14) {
                        set_px(x, y);
                    }
                }
            }
            Glyph::Pause => {
                for y in 2i32..=13 {
                    for x in 3..=6 {
                        set_px(x, y);
                    }
                    for x in 9..=12 {
                        set_px(x, y);
                    }
                }
            }
            Glyph::Prev => {
                for y in 3i32..=12 {
                    set_px(2, y);
                    set_px(3, y);
                    let dist = (y - 7).abs().min((y - 8).abs());
                    let span = (5 - dist).max(0) * 2;
                    for dx in 0..span {
                        set_px(13 - dx, y);
                    }
                }
            }
            Glyph::Next => {
                for y in 3i32..=12 {
                    set_px(12, y);
                    set_px(13, y);
                    let dist = (y - 7).abs().min((y - 8).abs());
                    let span = (5 - dist).max(0) * 2;
                    for dx in 0..span {
                        set_px(2 + dx, y);
                    }
                }
            }
        }

        unsafe {
            let bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: W,
                    biHeight: -H, // top-down
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut bits: *mut c_void = std::ptr::null_mut();
            let hbm_color: HBITMAP =
                CreateDIBSection(None, &bmi, DIB_RGB_COLORS, &mut bits, None, 0).ok()?;
            if bits.is_null() {
                let _ = DeleteObject(hbm_color);
                return None;
            }
            std::ptr::copy_nonoverlapping(
                pixels.as_ptr() as *const u8,
                bits as *mut u8,
                pixels.len() * 4,
            );

            let mask_bits = [0u8; 32];
            let hbm_mask = CreateBitmap(W, H, 1, 1, Some(mask_bits.as_ptr() as *const c_void));

            let info = ICONINFO {
                fIcon: true.into(),
                xHotspot: 0,
                yHotspot: 0,
                hbmMask: hbm_mask,
                hbmColor: hbm_color,
            };
            let icon = CreateIconIndirect(&info).ok();
            let _ = DeleteObject(hbm_color);
            let _ = DeleteObject(hbm_mask);
            icon
        }
    }

    fn make_tooltip(text: &str) -> [u16; 260] {
        let mut buf = [0u16; 260];
        for (i, ch) in text.encode_utf16().take(259).enumerate() {
            buf[i] = ch;
        }
        buf
    }

    unsafe extern "system" fn subclass_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _uid: usize,
        _ref_data: usize,
    ) -> LRESULT {
        if msg == WM_COMMAND {
            let hi = ((wparam.0 >> 16) & 0xFFFF) as u32;
            let lo = (wparam.0 & 0xFFFF) as u32;
            if hi == THBN_CLICKED {
                if let Some(app) = APP_HANDLE.get() {
                    let action = match lo {
                        BTN_PREV => Some("previous"),
                        BTN_TOGGLE => Some("toggle"),
                        BTN_NEXT => Some("next"),
                        _ => None,
                    };
                    if let Some(act) = action {
                        let _ = app.emit("harmonic:media-key", act);
                    }
                }
                return LRESULT(0);
            }
        }
        DefSubclassProc(hwnd, msg, wparam, lparam)
    }

    pub struct TaskbarThumbControls {
        hwnd_raw: isize,
        icon_prev: Option<HICON>,
        icon_play: Option<HICON>,
        icon_pause: Option<HICON>,
        icon_next: Option<HICON>,
        initialized: bool,
    }

    // Raw HWND + HICON handles are only used on Win32 UI calls wrapped safely
    unsafe impl Send for TaskbarThumbControls {}
    unsafe impl Sync for TaskbarThumbControls {}

    impl TaskbarThumbControls {
        pub fn new(app: AppHandle, hwnd_ptr: Option<*mut c_void>) -> Self {
            let _ = APP_HANDLE.set(app);
            let Some(ptr) = hwnd_ptr else {
                return Self {
                    hwnd_raw: 0,
                    icon_prev: None,
                    icon_play: None,
                    icon_pause: None,
                    icon_next: None,
                    initialized: false,
                };
            };
            let hwnd = HWND(ptr);
            let icon_prev = create_glyph_icon(Glyph::Prev);
            let icon_play = create_glyph_icon(Glyph::Play);
            let icon_pause = create_glyph_icon(Glyph::Pause);
            let icon_next = create_glyph_icon(Glyph::Next);

            let mut initialized = false;
            unsafe {
                let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
                let _ = SetWindowSubclass(hwnd, Some(subclass_proc), SUBCLASS_ID, 0);
                if let Ok(tb) = CoCreateInstance::<_, ITaskbarList3>(
                    &TaskbarList,
                    None,
                    CLSCTX_INPROC_SERVER,
                ) {
                    if tb.HrInit().is_ok() {
                        let buttons = [
                            THUMBBUTTON {
                                dwMask: THB_ICON | THB_TOOLTIP,
                                iId: BTN_PREV,
                                hIcon: icon_prev.unwrap_or_default(),
                                szTip: make_tooltip("Previous"),
                                dwFlags: THBF_ENABLED,
                                ..Default::default()
                            },
                            THUMBBUTTON {
                                dwMask: THB_ICON | THB_TOOLTIP,
                                iId: BTN_TOGGLE,
                                hIcon: icon_play.unwrap_or_default(),
                                szTip: make_tooltip("Play / Pause"),
                                dwFlags: THBF_ENABLED,
                                ..Default::default()
                            },
                            THUMBBUTTON {
                                dwMask: THB_ICON | THB_TOOLTIP,
                                iId: BTN_NEXT,
                                hIcon: icon_next.unwrap_or_default(),
                                szTip: make_tooltip("Next"),
                                dwFlags: THBF_ENABLED,
                                ..Default::default()
                            },
                        ];
                        if tb.ThumbBarAddButtons(hwnd, &buttons).is_ok() {
                            initialized = true;
                        }
                    }
                }
            }

            Self {
                hwnd_raw: ptr as isize,
                icon_prev,
                icon_play,
                icon_pause,
                icon_next,
                initialized,
            }
        }

        pub fn set_playing(&mut self, playing: bool) {
            if !self.initialized || self.hwnd_raw == 0 {
                return;
            }
            let hwnd = HWND(self.hwnd_raw as *mut c_void);
            let icon = if playing {
                self.icon_pause.unwrap_or_default()
            } else {
                self.icon_play.unwrap_or_default()
            };
            let tip = if playing { "Pause" } else { "Play" };
            unsafe {
                let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
                if let Ok(tb) = CoCreateInstance::<_, ITaskbarList3>(
                    &TaskbarList,
                    None,
                    CLSCTX_INPROC_SERVER,
                ) {
                    let _ = tb.HrInit();
                    let btn = [THUMBBUTTON {
                        dwMask: THB_ICON | THB_TOOLTIP,
                        iId: BTN_TOGGLE,
                        hIcon: icon,
                        szTip: make_tooltip(tip),
                        dwFlags: THBF_ENABLED,
                        ..Default::default()
                    }];
                    let _ = tb.ThumbBarUpdateButtons(hwnd, &btn);
                }
            }
        }
    }

    impl Drop for TaskbarThumbControls {
        fn drop(&mut self) {
            unsafe {
                for ic in [self.icon_prev, self.icon_play, self.icon_pause, self.icon_next]
                    .into_iter()
                    .flatten()
                {
                    let _ = DestroyIcon(ic);
                }
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub use win_impl::TaskbarThumbControls;

#[cfg(not(target_os = "windows"))]
pub struct TaskbarThumbControls;

#[cfg(not(target_os = "windows"))]
impl TaskbarThumbControls {
    pub fn new(_app: AppHandle, _hwnd_ptr: Option<*mut std::ffi::c_void>) -> Self {
        Self
    }
    pub fn set_playing(&mut self, _playing: bool) {}
}
