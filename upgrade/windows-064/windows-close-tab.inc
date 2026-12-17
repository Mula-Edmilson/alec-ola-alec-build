            "close_tab" => {
                // Invoke the close button belonging to one exact browser-chrome tab.
                // Never send a blind Ctrl+W, click page content, or close an ambiguous tab.
                let exe = std::path::Path::new(&self.w.exe).file_stem().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
                if !["chrome", "msedge", "firefox", "brave", "opera", "vivaldi"].contains(&exe.as_str()) {
                    return Err("browser_tab_target_not_supported".into());
                }
                let title = s_str(s, "text").filter(|x| !x.trim().is_empty()).ok_or("browser_tab_title_required")?;
                let tree = self.tree();
                let tabs: Vec<usize> = tree.nodes.iter().enumerate().filter(|(_, n)| n.ct == CT_TABITEM && !n.web && !n.web_root && n.enabled).map(|(i, _)| i).collect();
                let matches: Vec<usize> = tabs.iter().copied().filter(|&i| fold(&tree.nodes[i].label()) == fold(title)).collect();
                if matches.len() != 1 {
                    return Err(if matches.is_empty() { "browser_tab_target_not_found" } else { "browser_tab_target_ambiguous" }.into());
                }
                // Preserve the browser window if this is the last visible tab.
                if tabs.len() < 2 { return Err("browser_tab_last_tab_requires_window_close".into()); }
                let tab = matches[0];
                let mut stack = tree.nodes[tab].kids.clone();
                let mut close = Vec::new();
                while let Some(i) = stack.pop() {
                    let node = &tree.nodes[i];
                    if node.web || node.web_root || node.ct == CT_TABITEM { continue; }
                    let label = fold(&node.label());
                    if node.ct == CT_BUTTON && node.enabled && node.invoke &&
                        ["close tab", "fechar separador", "fechar guia", "fechar aba", "close"].contains(&label.as_str()) {
                        close.push(i);
                    }
                    stack.extend(node.kids.iter().copied());
                }
                if close.len() != 1 { return Err("browser_tab_close_control_unavailable".into()); }
                let button = &tree.nodes[close[0]];
                self.emit_step("close_tab", Some(button), None, title, None);
                if !invoke(&button.el) { return Err("browser_tab_effect_unverified".into()); }
                for _ in 0..8 {
                    ms(150);
                    let after = self.tree();
                    let remaining: Vec<&Node> = after.nodes.iter().filter(|n| n.ct == CT_TABITEM && !n.web && !n.web_root && n.enabled).collect();
                    if remaining.len() + 1 == tabs.len() && !remaining.iter().any(|n| fold(&n.label()) == fold(title)) {
                        self.done.push(format!("verified closed browser tab \"{title}\""));
                        self.controls = walk(&self.w);
                        return Ok(());
                    }
                }
                return Err("browser_tab_effect_unverified".into());
            }
