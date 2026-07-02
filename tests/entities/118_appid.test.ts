// Port of upstream/tests/test_01_dxf_entities/test_118_appid_table_entry.py
// Created: 16.03.2011, 2018 rewritten for pytest
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { AppID } from "../../src/entities/appid.js";

function newAppid(): AppID {
  return AppID.new({
    handle: "FFFF",
    dxfattribs: {
      name: "EZDXF",
    },
  }) as AppID;
}

describe("AppID table entry", () => {
  it("test name", () => {
    const appid = newAppid();
    expect(appid.dxf.name).toBe("EZDXF");
  });
});
