!macro customInstall
  CreateShortCut "$SMPROGRAMS\Uninstall APEX LABS SMS.lnk" "$INSTDIR\Uninstall APEX LABS SMS.exe"
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\Uninstall APEX LABS SMS.lnk"
!macroend
