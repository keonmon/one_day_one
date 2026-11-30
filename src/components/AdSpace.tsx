import{StyleSheet,Text,View}from'react-native';
export function AdSpace(){return <View accessibilityLabel="광고 배너 영역" style={s.box}><Text style={s.title}>광고 영역</Text><Text style={s.note}>향후 광고 연결 · 현재 비어 있음</Text></View>}
const s=StyleSheet.create({box:{minHeight:54,borderWidth:1,borderStyle:'dashed',borderColor:'#d8ddd8',borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:'#fafbf9'},title:{color:'#88928c',fontSize:11,fontWeight:'700'},note:{color:'#a3aaa5',fontSize:10,marginTop:2}});
