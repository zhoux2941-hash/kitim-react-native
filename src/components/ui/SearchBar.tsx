import React, { useState } from 'react';
import { View, TextInput, StyleProp, ViewStyle, StyleSheet, GestureResponderEvent, Pressable } from 'react-native';
import Icon from 'react-native-vector-icons/AntDesign';
import { rpx } from '@/utils/screen';
import color from '@/components/library/style';

interface Props {
  placeholder?: string;
  theme?: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  autoFocus?: boolean;
  onPress?: ((event: GestureResponderEvent) => void) | undefined;
  onSubmitEditing?: (text: string) => void;
  value?: string;
  onChangeText?: (text: string) => void;
  showClear?: boolean;
  onClear?: () => void;
}

const SearchBar: React.FC<Props> = (props) => {
  const isControlled = props.value !== undefined;
  const [internalValue, setInternalValue] = useState('');
  const currentValue = isControlled ? props.value : internalValue;
  const {
    placeholder,
    style,
    disabled = false,
    onPress,
    autoFocus = false,
    onSubmitEditing,
    theme = 'dark',
    onChangeText,
    showClear = false,
    onClear,
  } = props;

  return (
    <View style={style}>
      <Pressable style={[styles.container, theme === 'dark' ? styles.dark : styles.light]} onPress={onPress}>
        <Icon name="search1" size={16} color="#909399" />
        <TextInput
          returnKeyType="search"
          autoCapitalize="none"
          enablesReturnKeyAutomatically={true}
          style={[styles.input]}
          placeholder={placeholder}
          editable={!disabled}
          autoFocus={autoFocus}
          value={currentValue}
          onChangeText={(text) => {
            if (!isControlled) setInternalValue(text);
            onChangeText?.(text);
          }}
          onSubmitEditing={() => onSubmitEditing && onSubmitEditing(currentValue)}
        />
        {showClear && currentValue.length > 0 && (
          <Pressable
            onPress={() => {
              if (!isControlled) setInternalValue('');
              onClear?.();
            }}
            hitSlop={8}
          >
            <Icon name="closecircle" size={16} color="#c0c4cc" />
          </Pressable>
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    height: rpx(34),
    borderRadius: rpx(17),
    paddingLeft: rpx(12),
    paddingRight: rpx(12),
  },
  input: {
    flex: 1,
    padding: 0,
    marginLeft: rpx(6),
    fontSize: rpx(14),
    color: color.color_text_paragraph,
  },
  light: {
    backgroundColor: color.color_text_base_inverse,
  },
  dark: {
    backgroundColor: 'rgb(242, 242, 242)',
  },
});

export default SearchBar;
