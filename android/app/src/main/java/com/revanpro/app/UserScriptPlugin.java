package com.revanpro.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "UserScript")
public class UserScriptPlugin extends Plugin {
    @Override
    public void load() {
        getBridge().injectScriptBeforeLoad("webOSUserScripts/userScript.js");
    }
}
