include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-uboot-failsafe
PKG_VERSION:=1.0
PKG_RELEASE:=1
PKG_LICENSE:=MIT
PKG_MAINTAINER:=SL3000

include $(INCLUDE_DIR)/package.mk

define Package/luci-app-uboot-failsafe
	SECTION:=luci
	CATEGORY:=LuCI
	SUBMENU:=3. Applications
	TITLE:=Quick reboot into U-Boot failsafe recovery (SL3000)
	DEPENDS:=+luci-base +uboot-envtools
	PKGARCH:=all
endef

define Package/luci-app-uboot-failsafe/description
	One-click reboot into the U-Boot failsafe web recovery UI on SL3000
	(MT798x / hanwckf-style U-Boot) by setting the 'failsafe' env variable.
	Eliminates holding the physical mesh/reset button on every flash.
endef

define Build/Prepare
endef

define Build/Compile
endef

define Package/luci-app-uboot-failsafe/install
	$(INSTALL_DIR) $(1)/usr/libexec/rpcd
	$(INSTALL_BIN) ./root/usr/libexec/rpcd/uboot-failsafe $(1)/usr/libexec/rpcd/uboot-failsafe
	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./root/usr/share/rpcd/acl.d/luci-app-uboot-failsafe.json $(1)/usr/share/rpcd/acl.d/
	$(INSTALL_DIR) $(1)/usr/share/luci/menu.d
	$(INSTALL_DATA) ./root/usr/share/luci/menu.d/luci-app-uboot-failsafe.json $(1)/usr/share/luci/menu.d/
	$(INSTALL_DIR) $(1)/www/luci-static/resources/view/system
	$(INSTALL_DATA) ./htdocs/luci-static/resources/view/system/uboot-failsafe.js $(1)/www/luci-static/resources/view/system/
endef

$(eval $(call BuildPackage,luci-app-uboot-failsafe))
